import { Body, Controller, Delete, Get, HttpCode, Injectable, Put, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { CurrentUser, Public, type AuthUser } from '../common/auth';
import { PrismaService } from '../common/prisma.service';
import { ZodPipe } from '../common/zod.pipe';
import { IntegrationsService } from '../integrations/integrations.service';

/**
 * Community map: hosts with live chargers and drivers who want charging, both shown at an
 * approximate location (snapped to a ~1 km grid) so nobody's home can be found from it.
 */

const CELL = 0.01; // degrees: about 1.1 km north–south, 0.7 km east–west in the UK
const MILE = 1609.34;

/** Snap to a grid cell, then place deterministically inside it so pins don't stack. */
export function coarse(lat: number, lng: number, seed: string) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  const a = ((h >>> 0) % 1000) / 1000;
  const b = ((h >>> 10) % 1000) / 1000;
  return {
    lat: Math.round((Math.floor(lat / CELL) * CELL + (0.15 + a * 0.7) * CELL) * 1e5) / 1e5,
    lng: Math.round((Math.floor(lng / CELL) * CELL + (0.15 + b * 0.7) * CELL) * 1e5) / 1e5,
  };
}

function metres(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 6_371_000;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}

const mapSchema = z.object({
  type: z.enum(['both', 'hosts', 'drivers']).default('both'),
  lat: z.coerce.number().min(-90).max(90).optional(),
  lng: z.coerce.number().min(-180).max(180).optional(),
  miles: z.coerce.number().min(1).max(200).optional(),
});
type MapQuery = z.infer<typeof mapSchema>;

const requestSchema = z.object({
  postcode: z.string().min(2).max(10),
  note: z.string().max(140).optional(),
});

export type CommunityPoint = { kind: 'host' | 'driver'; id: string; lat: number; lng: number; label: string; detail: string; chargerId?: string };

@Injectable()
export class CommunityMapService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly integrations: IntegrationsService,
  ) {}

  async map(q: MapQuery) {
    const centre = q.lat !== undefined && q.lng !== undefined ? { lat: q.lat, lng: q.lng } : null;
    const radius = (q.miles ?? 10) * MILE;
    const near = (p: { lat: number; lng: number }) => !centre || metres(centre, p) <= radius;
    const points: CommunityPoint[] = [];

    if (q.type !== 'drivers') {
      const chargers = await this.prisma.charger.findMany({
        where: { status: 'LIVE' },
        select: { id: true, hostId: true, town: true, powerKw: true, publicLat: true, publicLng: true },
        take: 10_000,
      });
      for (const c of chargers) {
        if (!near({ lat: c.publicLat, lng: c.publicLng })) continue;
        points.push({ kind: 'host', id: `h-${c.id}`, chargerId: c.id, ...coarse(c.publicLat, c.publicLng, c.id), label: 'Host', detail: `${c.powerKw} kW home charger · ${c.town}` });
      }
    }
    if (q.type !== 'hosts') {
      const requests = await this.prisma.chargingRequest.findMany({
        where: { user: { deletedAt: null, suspendedAt: null } },
        select: { id: true, area: true, lat: true, lng: true, note: true, createdAt: true },
        take: 10_000,
      });
      for (const r of requests) {
        if (!near(r)) continue;
        const since = r.createdAt.toLocaleDateString('en-GB', { month: 'short', year: 'numeric' });
        points.push({ kind: 'driver', id: `d-${r.id}`, ...coarse(r.lat, r.lng, r.id), label: 'Driver looking for charging', detail: [r.area, `since ${since}`].filter(Boolean).join(' · ') + (r.note ? ` — “${r.note}”` : '') });
      }
    }
    return {
      hosts: points.filter((p) => p.kind === 'host').length,
      drivers: points.filter((p) => p.kind === 'driver').length,
      points,
    };
  }

  async mine(userId: string) {
    const request = await this.prisma.chargingRequest.findUnique({ where: { userId }, select: { postcode: true, area: true, note: true, createdAt: true } });
    return { request };
  }

  async set(userId: string, b: z.infer<typeof requestSchema>) {
    const pc = await this.integrations.postcode(b.postcode);
    const data = { postcode: pc.postcode, area: pc.district ?? pc.town ?? null, lat: pc.lat, lng: pc.lng, note: b.note?.trim() || null };
    const r = await this.prisma.chargingRequest.upsert({ where: { userId }, create: { userId, ...data }, update: data });
    const nearbyHosts = (await this.map({ type: 'hosts', lat: r.lat, lng: r.lng, miles: 2 })).hosts;
    return { postcode: r.postcode, area: r.area, note: r.note, createdAt: r.createdAt, nearbyHosts };
  }

  async remove(userId: string) {
    await this.prisma.chargingRequest.deleteMany({ where: { userId } });
    return { ok: true };
  }
}

@ApiTags('community')
@Controller()
export class CommunityMapController {
  constructor(private readonly svc: CommunityMapService) {}

  @Public()
  @Get('community-map')
  map(@Query(new ZodPipe(mapSchema)) q: MapQuery) {
    return this.svc.map(q);
  }

  @Get('me/charging-request')
  mine(@CurrentUser() u: AuthUser) {
    return this.svc.mine(u.id);
  }

  @Put('me/charging-request')
  set(@CurrentUser() u: AuthUser, @Body(new ZodPipe(requestSchema)) b: z.infer<typeof requestSchema>) {
    return this.svc.set(u.id, b);
  }

  @Delete('me/charging-request')
  @HttpCode(200)
  remove(@CurrentUser() u: AuthUser) {
    return this.svc.remove(u.id);
  }
}
