import { Controller, Get, HttpCode, Injectable, Logger, NotFoundException, type OnApplicationBootstrap, Param, Post, Query } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { ApiTags } from '@nestjs/swagger';
import { Prisma } from '@prisma/client';
import { CONNECTORS, type Connector } from '@charger/core';
import { z } from 'zod';
import { Public, Roles } from '../common/auth';
import { PrismaService } from '../common/prisma.service';
import { ZodPipe } from '../common/zod.pipe';
import { env } from '../config';

/**
 * Public charge points (rapid hubs, car parks, lamp posts) shown next to neighbour chargers.
 *
 * Data: Open Charge Map (openchargemap.org), user contributions under CC BY 4.0 and imported
 * open datasets under their own open licences. We only import records marked as open data,
 * keep the data provider and licence on every point, and show attribution wherever the data
 * appears. Refreshed nightly; points that disappear from the source are removed.
 */

const OCM = 'https://api.openchargemap.io/v3/poi';
const UK = { south: 49.8, north: 61.0, west: -8.7, east: 2.0 };
const PAGE = 5000;
const REMOVED_STATUS = new Set([200, 210]); // Removed (decommissioned / duplicate)
/** EVShare is a commercial service: skip data under non-commercial or no-derivatives licences. */
const RESTRICTED_LICENCE = /\bNC\b|non-?commercial|\bND\b|no-?deriv/i;

/** Open Charge Map connection type → EVShare connector code. */
const OCM_CONNECTOR: Record<number, Connector> = {
  25: 'TYPE2_SOCKET',
  1036: 'TYPE2_TETHERED',
  33: 'CCS',
  32: 'CCS',
  2: 'CHADEMO',
  1: 'TYPE1',
};

export const SPEEDS = [
  { key: 'slow', label: 'Slow (under 7 kW)', min: 0, max: 7 },
  { key: 'fast', label: 'Fast (7–22 kW)', min: 7, max: 25 },
  { key: 'rapid', label: 'Rapid (25–99 kW)', min: 25, max: 100 },
  { key: 'ultra', label: 'Ultra-rapid (100 kW+)', min: 100, max: 100_000 },
] as const;

export function slugify(s: string) {
  return s
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

type OcmPoi = {
  ID: number;
  DataProvider?: { Title?: string; License?: string };
  OperatorInfo?: { Title?: string };
  UsageType?: { Title?: string };
  UsageCost?: string;
  StatusTypeID?: number;
  StatusType?: { Title?: string; IsOperational?: boolean };
  AddressInfo: { Title?: string; AddressLine1?: string; AddressLine2?: string; Town?: string; StateOrProvince?: string; Postcode?: string; Latitude: number; Longitude: number };
  Connections?: Array<{ ConnectionTypeID?: number; ConnectionType?: { Title?: string }; PowerKW?: number; Quantity?: number; LevelID?: number; StatusType?: { IsOperational?: boolean } }>;
  NumberOfPoints?: number;
  DateLastStatusUpdate?: string;
};

export type PublicChargerRow = {
  id: string;
  name: string;
  address: string | null;
  town: string | null;
  postcode: string | null;
  lat: number;
  lng: number;
  operator: string | null;
  connectors: string[];
  maxPowerKw: number | null;
  points: number;
  usageCost: string | null;
  operational: boolean;
  distanceM?: number;
};

const CARD_COLUMNS = Prisma.sql`id, name, address, town, postcode, lat, lng, operator, connectors, "maxPowerKw", points, "usageCost", operational`;

const clean = (s?: string | null) => (s ?? '').replace(/\s+/g, ' ').trim() || null;

export function mapPoi(p: OcmPoi) {
  const a = p.AddressInfo;
  const conns = (p.Connections ?? []).map((c) => ({
    type: clean(c.ConnectionType?.Title) ?? 'Unknown',
    connector: (c.ConnectionTypeID && OCM_CONNECTOR[c.ConnectionTypeID]) || null,
    powerKw: c.PowerKW ?? null,
    quantity: c.Quantity ?? 1,
  }));
  const connectors = [...new Set(conns.map((c) => c.connector).filter((c): c is Connector => !!c))];
  const powers = conns.map((c) => c.powerKw ?? 0).filter((n) => n > 0);
  const address = [a.AddressLine1, a.AddressLine2].map(clean).filter(Boolean).join(', ') || null;
  return {
    id: `ocm-${p.ID}`,
    sourceId: p.ID,
    name: clean(a.Title) ?? address ?? 'Public charge point',
    address,
    town: clean(a.Town),
    postcode: clean(a.Postcode)?.toUpperCase() ?? null,
    lat: a.Latitude,
    lng: a.Longitude,
    operator: clean(p.OperatorInfo?.Title)?.replace(/^\(Unknown Operator\)$/i, '') || null,
    connectors,
    maxPowerKw: powers.length ? Math.max(...powers) : null,
    points: p.NumberOfPoints ?? Math.max(1, conns.reduce((n, c) => n + (c.quantity || 1), 0)),
    usageType: clean(p.UsageType?.Title),
    usageCost: clean(p.UsageCost),
    status: clean(p.StatusType?.Title),
    operational: p.StatusType?.IsOperational !== false,
    connections: conns,
    dataProvider: clean(p.DataProvider?.Title),
    dataLicence: clean(p.DataProvider?.License),
    sourceUpdatedAt: p.DateLastStatusUpdate ? new Date(p.DateLastStatusUpdate) : null,
  };
}

const searchSchema = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
  radiusM: z.coerce.number().int().min(100).max(50_000).default(8000),
  connector: z.enum(CONNECTORS).optional(),
  minPowerKw: z.coerce.number().min(0).max(1000).optional(),
  limit: z.coerce.number().int().min(1).max(300).default(150),
});
type SearchInput = z.infer<typeof searchSchema>;

@Injectable()
export class PublicChargersService implements OnApplicationBootstrap {
  private readonly log = new Logger('PublicChargers');
  private running = false;

  constructor(private readonly prisma: PrismaService) {}

  // ---------- Import ----------

  /** Until one full import has finished, start one on boot instead of waiting for the night. */
  onApplicationBootstrap() {
    if (env().PUBLIC_CHARGERS_IMPORT === 'off' || env().NODE_ENV === 'test') return;
    setTimeout(async () => {
      // Remove anything already stored under a licence we can't use commercially.
      const restricted = await this.prisma.publicCharger.findMany({ select: { id: true, dataLicence: true } }).catch(() => []);
      const drop = restricted.filter((r) => RESTRICTED_LICENCE.test(r.dataLicence ?? '')).map((r) => r.id);
      if (drop.length) await this.prisma.publicCharger.deleteMany({ where: { id: { in: drop } } }).catch(() => undefined);
      const done = await this.prisma.platformSetting.findUnique({ where: { key: 'publicChargers.lastImport' } }).catch(() => undefined);
      if (done === null) await this.importAll().catch((e) => this.log.error('First import failed', e as Error));
    }, 45_000);
  }

  @Cron('30 3 * * *', { timeZone: 'Europe/London' })
  async nightly() {
    if (env().PUBLIC_CHARGERS_IMPORT === 'off') return;
    await this.importAll().catch((e) => this.log.error('Import failed', e as Error));
  }

  /** Imports the UK in tiles, splitting any tile that hits the page size, then enriches new points with area/region. */
  async importAll() {
    if (this.running) return { started: false, reason: 'An import is already running.' };
    this.running = true;
    const startedAt = new Date();
    let fetched = 0;
    try {
      const tiles: Array<[number, number, number, number]> = [];
      for (let lat = UK.south; lat < UK.north; lat += 1) for (let lng = UK.west; lng < UK.east; lng += 1) tiles.push([lat, lng, Math.min(lat + 1, UK.north), Math.min(lng + 1, UK.east)]);
      while (tiles.length) {
        const [s, w, n, e] = tiles.shift()!;
        const pois = await this.fetchTile(s, w, n, e);
        if (pois.length >= PAGE && n - s > 0.05) {
          const mLat = (s + n) / 2;
          const mLng = (w + e) / 2;
          tiles.unshift([s, w, mLat, mLng], [s, mLng, mLat, e], [mLat, w, n, mLng], [mLat, mLng, n, e]);
          continue;
        }
        const rows = pois.filter((p) => p.AddressInfo?.Latitude && !REMOVED_STATUS.has(p.StatusTypeID ?? 0) && !RESTRICTED_LICENCE.test(p.DataProvider?.License ?? '')).map(mapPoi);
        await this.upsert(rows, startedAt);
        fetched += rows.length;
        await new Promise((r) => setTimeout(r, 250)); // be gentle with a community service
      }
      // Only prune when the import clearly worked, so a source outage never empties the map.
      let removed = 0;
      if (fetched > 1000) removed = await this.prisma.publicCharger.deleteMany({ where: { seenAt: { lt: startedAt } } }).then((r) => r.count);
      const enriched = await this.enrichAreas();
      await this.prisma.platformSetting.upsert({
        where: { key: 'publicChargers.lastImport' },
        create: { key: 'publicChargers.lastImport', value: { at: new Date().toISOString(), fetched, removed, enriched } },
        update: { value: { at: new Date().toISOString(), fetched, removed, enriched } },
      });
      this.log.log(`Imported ${fetched} public charge points (${removed} removed, ${enriched} areas added)`);
      return { started: true, fetched, removed, enriched };
    } finally {
      this.running = false;
    }
  }

  private async fetchTile(s: number, w: number, n: number, e: number): Promise<OcmPoi[]> {
    const params = new URLSearchParams({
      output: 'json',
      countrycode: 'GB',
      opendata: 'true',
      compact: 'false',
      verbose: 'false',
      maxresults: String(PAGE),
      boundingbox: `(${n},${w}),(${s},${e})`,
      client: 'evshare',
    });
    const key = env().OCM_API_KEY;
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        const res = await fetch(`${OCM}?${params}`, {
          headers: { 'User-Agent': 'EVShare/1.0 (+https://charger.dbsgroup.io)', ...(key ? { 'X-API-Key': key } : {}) },
          signal: AbortSignal.timeout(90_000),
        });
        if (res.status === 401 || res.status === 403) throw new Error(`Open Charge Map refused the request (${res.status}). Set OCM_API_KEY.`);
        if (!res.ok) throw new Error(`Open Charge Map ${res.status}`);
        return (await res.json()) as OcmPoi[];
      } catch (err) {
        if (attempt === 3 || /OCM_API_KEY/.test((err as Error).message)) throw err;
        await new Promise((r) => setTimeout(r, attempt * 5000));
      }
    }
    return [];
  }

  private async upsert(rows: ReturnType<typeof mapPoi>[], seenAt: Date) {
    for (let i = 0; i < rows.length; i += 500) {
      const batch = rows.slice(i, i + 500);
      if (!batch.length) continue;
      const values = batch.map(
        (r) => Prisma.sql`(${r.id}::text, 'OCM', ${r.sourceId}::int, ${r.name}::text, ${r.address}::text, ${r.town}::text, ${r.postcode}::text, ${r.lat}::float8, ${r.lng}::float8,
          ST_SetSRID(ST_MakePoint(${r.lng}::float8, ${r.lat}::float8), 4326)::geography, ${r.operator}::text, ${r.connectors}::text[], ${r.maxPowerKw}::float8, ${r.points}::int,
          ${r.usageType}::text, ${r.usageCost}::text, ${r.status}::text, ${r.operational}::boolean, ${JSON.stringify(r.connections)}::jsonb, ${r.dataProvider}::text, ${r.dataLicence}::text,
          ${r.sourceUpdatedAt}::timestamp, ${seenAt}::timestamp, now())`,
      );
      await this.prisma.$executeRaw`
        INSERT INTO "PublicCharger" (id, source, "sourceId", name, address, town, postcode, lat, lng, location, operator, connectors, "maxPowerKw", points,
          "usageType", "usageCost", status, operational, connections, "dataProvider", "dataLicence", "sourceUpdatedAt", "seenAt", "updatedAt")
        VALUES ${Prisma.join(values)}
        ON CONFLICT (id) DO UPDATE SET
          name = EXCLUDED.name, address = EXCLUDED.address, town = EXCLUDED.town, postcode = COALESCE(EXCLUDED.postcode, "PublicCharger".postcode),
          area = CASE WHEN abs("PublicCharger".lat - EXCLUDED.lat) + abs("PublicCharger".lng - EXCLUDED.lng) > 0.002 THEN NULL ELSE "PublicCharger".area END,
          "areaSlug" = CASE WHEN abs("PublicCharger".lat - EXCLUDED.lat) + abs("PublicCharger".lng - EXCLUDED.lng) > 0.002 THEN NULL ELSE "PublicCharger"."areaSlug" END,
          "regionSlug" = CASE WHEN abs("PublicCharger".lat - EXCLUDED.lat) + abs("PublicCharger".lng - EXCLUDED.lng) > 0.002 THEN NULL ELSE "PublicCharger"."regionSlug" END,
          lat = EXCLUDED.lat, lng = EXCLUDED.lng, location = EXCLUDED.location, operator = EXCLUDED.operator, connectors = EXCLUDED.connectors,
          "maxPowerKw" = EXCLUDED."maxPowerKw", points = EXCLUDED.points, "usageType" = EXCLUDED."usageType", "usageCost" = EXCLUDED."usageCost",
          status = EXCLUDED.status, operational = EXCLUDED.operational, connections = EXCLUDED.connections, "dataProvider" = EXCLUDED."dataProvider",
          "dataLicence" = EXCLUDED."dataLicence", "sourceUpdatedAt" = EXCLUDED."sourceUpdatedAt", "seenAt" = EXCLUDED."seenAt", "updatedAt" = now()`;
    }
  }

  /** Adds local authority (area) and region/nation from postcodes.io for points that don't have them yet. */
  private async enrichAreas() {
    let done = 0;
    for (;;) {
      const batch = await this.prisma.publicCharger.findMany({ where: { area: null, regionSlug: null }, select: { id: true, lat: true, lng: true }, take: 100 });
      if (!batch.length) break;
      let results: Array<{ result: Array<{ admin_district?: string; region?: string | null; country?: string; postcode?: string }> | null }> = [];
      try {
        const res = await fetch('https://api.postcodes.io/postcodes', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ geolocations: batch.map((b) => ({ latitude: b.lat, longitude: b.lng, radius: 2000, limit: 1 })) }),
          signal: AbortSignal.timeout(30_000),
        });
        results = res.ok ? (await res.json()).result : [];
      } catch {
        results = [];
      }
      if (!results.length) break;
      for (let i = 0; i < batch.length; i++) {
        const hit = results[i]?.result?.[0];
        const area = hit?.admin_district ?? null;
        const region = hit ? (hit.region ?? hit.country ?? null) : null;
        await this.prisma.publicCharger.update({
          where: { id: batch[i]!.id },
          // No postcode within 2 km (offshore, remote): mark as "Other" so we don't retry every night.
          data: { area, areaSlug: area ? slugify(area) : null, region: region ?? 'Other', regionSlug: slugify(region ?? 'Other') },
        });
        done++;
      }
      await new Promise((r) => setTimeout(r, 150));
    }
    return done;
  }

  // ---------- Reads ----------

  async search(q: SearchInput) {
    const point = Prisma.sql`ST_SetSRID(ST_MakePoint(${q.lng}, ${q.lat}), 4326)::geography`;
    const where: Prisma.Sql[] = [Prisma.sql`ST_DWithin(location, ${point}, ${q.radiusM})`, Prisma.sql`operational = true`];
    if (q.connector) where.push(Prisma.sql`${q.connector} = ANY(connectors)`);
    if (q.minPowerKw) where.push(Prisma.sql`"maxPowerKw" >= ${q.minPowerKw}`);
    const rows = await this.prisma.$queryRaw<Array<PublicChargerRow & { distance: number }>>`
      SELECT ${CARD_COLUMNS}, ST_Distance(location, ${point}) AS distance
      FROM "PublicCharger" WHERE ${Prisma.join(where, ' AND ')}
      ORDER BY distance ASC LIMIT ${q.limit}`;
    return rows.map(({ distance, ...r }) => ({ ...r, distanceM: Math.round(Number(distance)) }));
  }

  async detail(id: string) {
    const c = await this.prisma.publicCharger.findUnique({
      where: { id },
      select: {
        id: true, name: true, address: true, town: true, postcode: true, area: true, areaSlug: true, region: true, regionSlug: true, lat: true, lng: true,
        operator: true, connectors: true, maxPowerKw: true, points: true, usageType: true, usageCost: true, status: true, operational: true,
        connections: true, dataProvider: true, dataLicence: true, sourceUpdatedAt: true, sourceId: true, updatedAt: true,
      },
    });
    if (!c) throw new NotFoundException('Charge point not found.');
    const nearby = await this.search({ lat: c.lat, lng: c.lng, radiusM: 3000, limit: 7 });
    return { ...c, sourceUrl: `https://map.openchargemap.io/?id=${c.sourceId}`, nearby: nearby.filter((n) => n.id !== c.id).slice(0, 6) };
  }

  async stats() {
    const [counts, last] = await Promise.all([
      this.prisma.$queryRaw<Array<{ total: bigint; areas: bigint; regions: bigint }>>`
        SELECT COUNT(*)::bigint AS total, COUNT(DISTINCT "areaSlug")::bigint AS areas, COUNT(DISTINCT "regionSlug")::bigint AS regions
        FROM "PublicCharger" WHERE operational = true`,
      this.prisma.platformSetting.findUnique({ where: { key: 'publicChargers.lastImport' } }),
    ]);
    const c = counts[0]!;
    const providers = await this.prisma.$queryRaw<Array<{ provider: string | null; licence: string | null; count: bigint }>>`
      SELECT "dataProvider" AS provider, "dataLicence" AS licence, COUNT(*)::bigint AS count FROM "PublicCharger"
      GROUP BY 1, 2 ORDER BY count DESC`;
    return {
      total: Number(c.total),
      areas: Number(c.areas),
      regions: Number(c.regions),
      lastImport: (last?.value as { at?: string } | undefined)?.at ?? null,
      providers: providers.map((p) => ({ provider: p.provider ?? 'Open Charge Map contributors', licence: p.licence, count: Number(p.count) })),
    };
  }

  async regions() {
    const rows = await this.prisma.$queryRaw<Array<{ region: string; slug: string; count: bigint; areas: bigint }>>`
      SELECT region, "regionSlug" AS slug, COUNT(*)::bigint AS count, COUNT(DISTINCT "areaSlug")::bigint AS areas
      FROM "PublicCharger" WHERE operational = true AND "regionSlug" IS NOT NULL AND "regionSlug" <> 'other'
      GROUP BY region, "regionSlug" ORDER BY count DESC`;
    return rows.map((r) => ({ region: r.region, slug: r.slug, count: Number(r.count), areas: Number(r.areas) }));
  }

  async region(slug: string) {
    const rows = await this.prisma.$queryRaw<Array<{ region: string; area: string; slug: string; count: bigint; rapid: bigint }>>`
      SELECT region, area, "areaSlug" AS slug, COUNT(*)::bigint AS count, COUNT(*) FILTER (WHERE "maxPowerKw" >= 25)::bigint AS rapid
      FROM "PublicCharger" WHERE operational = true AND "regionSlug" = ${slug} AND "areaSlug" IS NOT NULL
      GROUP BY region, area, "areaSlug" ORDER BY area`;
    if (!rows.length) throw new NotFoundException('Region not found.');
    return { region: rows[0]!.region, slug, total: rows.reduce((n, r) => n + Number(r.count), 0), areas: rows.map((r) => ({ area: r.area, slug: r.slug, count: Number(r.count), rapid: Number(r.rapid) })) };
  }

  async areas() {
    const rows = await this.prisma.$queryRaw<Array<{ area: string; slug: string; region: string; regionSlug: string; count: bigint }>>`
      SELECT area, "areaSlug" AS slug, MIN(region) AS region, MIN("regionSlug") AS "regionSlug", COUNT(*)::bigint AS count
      FROM "PublicCharger" WHERE operational = true AND "areaSlug" IS NOT NULL GROUP BY area, "areaSlug" ORDER BY area`;
    return rows.map((r) => ({ area: r.area, slug: r.slug, region: r.region, regionSlug: r.regionSlug, count: Number(r.count) }));
  }

  async area(slug: string) {
    const [summary] = await this.prisma.$queryRaw<Array<{ area: string; region: string; regionSlug: string; count: bigint; lat: number; lng: number; slow: bigint; fast: bigint; rapid: bigint; ultra: bigint }>>`
      SELECT MIN(area) AS area, MIN(region) AS region, MIN("regionSlug") AS "regionSlug", COUNT(*)::bigint AS count, AVG(lat) AS lat, AVG(lng) AS lng,
        COUNT(*) FILTER (WHERE COALESCE("maxPowerKw", 0) < 7)::bigint AS slow,
        COUNT(*) FILTER (WHERE "maxPowerKw" >= 7 AND "maxPowerKw" < 25)::bigint AS fast,
        COUNT(*) FILTER (WHERE "maxPowerKw" >= 25 AND "maxPowerKw" < 100)::bigint AS rapid,
        COUNT(*) FILTER (WHERE "maxPowerKw" >= 100)::bigint AS ultra
      FROM "PublicCharger" WHERE operational = true AND "areaSlug" = ${slug}`;
    if (!summary || !Number(summary.count)) throw new NotFoundException('Area not found.');
    const [operators, chargers] = await Promise.all([
      this.prisma.$queryRaw<Array<{ operator: string; count: bigint }>>`
        SELECT operator, COUNT(*)::bigint AS count FROM "PublicCharger"
        WHERE operational = true AND "areaSlug" = ${slug} AND operator IS NOT NULL GROUP BY operator ORDER BY count DESC LIMIT 8`,
      this.prisma.$queryRaw<PublicChargerRow[]>`
        SELECT ${CARD_COLUMNS} FROM "PublicCharger" WHERE operational = true AND "areaSlug" = ${slug}
        ORDER BY "maxPowerKw" DESC NULLS LAST, name LIMIT 60`,
    ]);
    return {
      area: summary.area,
      slug,
      region: summary.region,
      regionSlug: summary.regionSlug,
      count: Number(summary.count),
      lat: Number(summary.lat),
      lng: Number(summary.lng),
      bySpeed: { slow: Number(summary.slow), fast: Number(summary.fast), rapid: Number(summary.rapid), ultra: Number(summary.ultra) },
      operators: operators.map((o) => ({ operator: o.operator, count: Number(o.count) })),
      chargers,
    };
  }
}

@ApiTags('public-chargers')
@Controller('public-chargers')
export class PublicChargersController {
  constructor(private readonly svc: PublicChargersService) {}

  @Public()
  @Get('search')
  search(@Query(new ZodPipe(searchSchema)) q: SearchInput) {
    return this.svc.search(q);
  }

  @Public()
  @Get('stats')
  stats() {
    return this.svc.stats();
  }

  @Public()
  @Get('regions')
  regions() {
    return this.svc.regions();
  }

  @Public()
  @Get('regions/:slug')
  region(@Param('slug') slug: string) {
    return this.svc.region(slug);
  }

  @Public()
  @Get('areas')
  areas() {
    return this.svc.areas();
  }

  @Public()
  @Get('areas/:slug')
  area(@Param('slug') slug: string) {
    return this.svc.area(slug);
  }

  /** Staff: refresh from Open Charge Map now (runs in the background). */
  @Roles('ADMIN')
  @Post('import')
  @HttpCode(202)
  import() {
    void this.svc.importAll().catch(() => undefined);
    return { started: true };
  }

  @Public()
  @Get(':id')
  detail(@Param('id') id: string) {
    return this.svc.detail(id);
  }
}
