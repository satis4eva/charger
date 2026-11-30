import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { env, feeConfig } from '../config';
import { Prisma, type Charger, type PricingRule as DbPricing } from '@prisma/client';
import { ACTIVE_STATUSES, checkSlot, fuzzLocation, type PricingRule, type WeeklyRule } from '@charger/core';
import { PrismaService } from '../common/prisma.service';
import { normalisePostcode } from '../common/util';
import { IntegrationsService } from '../integrations/integrations.service';
import type { ChargerInput, PricingInput, SearchInput } from './chargers.schemas';

export function toCorePricing(p: DbPricing): PricingRule {
  return {
    type: p.type,
    pricePence: p.pricePence,
    minFeePence: p.minFeePence,
    idleFeePencePerHour: p.idleFeePencePerHour,
    idleGraceMinutes: p.idleGraceMinutes,
    peak: p.peakStart && p.peakEnd && p.peakPricePence ? { start: p.peakStart, end: p.peakEnd, pricePence: p.peakPricePence } : undefined,
  };
}

/** What anyone can see. The exact address, access notes and pin stay hidden until a booking is confirmed. */
export function publicCharger(c: Charger & { pricing?: DbPricing | null; host?: { id: string; firstName: string; avatarUrl: string | null; ratingAvg: number | null; ratingCount: number } }) {
  return {
    id: c.id,
    title: c.title,
    description: c.description,
    town: c.town,
    postcodeArea: c.postcode.split(' ')[0],
    lat: c.publicLat,
    lng: c.publicLng,
    connector: c.connector,
    powerKw: c.powerKw,
    make: c.make,
    model: c.model,
    photos: c.photos,
    parkingNotes: c.parkingNotes,
    houseRules: c.houseRules,
    instantBook: c.instantBook,
    allowUnattended: c.allowUnattended,
    modes: c.modes,
    minMinutes: c.minMinutes,
    maxMinutes: c.maxMinutes,
    energySource: c.energySource,
    ratingAvg: c.ratingAvg,
    ratingCount: c.ratingCount,
    status: c.status,
    pricing: c.pricing ? toCorePricing(c.pricing) : null,
    host: c.host ? { id: c.host.id, firstName: c.host.firstName, avatarUrl: c.host.avatarUrl, ratingAvg: c.host.ratingAvg, ratingCount: c.host.ratingCount } : undefined,
  };
}

const hostSelect = { id: true, firstName: true, avatarUrl: true, ratingAvg: true, ratingCount: true } as const;

@Injectable()
export class ChargersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly integrations: IntegrationsService,
  ) {}

  private async locate(input: Pick<ChargerInput, 'addressLine1' | 'addressLine2' | 'town' | 'postcode'>) {
    const pc = await this.integrations.postcode(input.postcode);
    const exact = await this.integrations.geocode([input.addressLine1, input.addressLine2, input.town, pc.postcode].filter(Boolean).join(', '));
    return { postcode: pc.postcode, lat: exact?.lat ?? pc.lat, lng: exact?.lng ?? pc.lng };
  }

  private async setGeography(id: string, lat: number, lng: number) {
    await this.prisma.$executeRaw`UPDATE "Charger" SET location = ST_SetSRID(ST_MakePoint(${lng}, ${lat}), 4326)::geography WHERE id = ${id}`;
  }

  async create(hostId: string, input: ChargerInput) {
    const where = await this.locate(input);
    const id = `chg_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
    const pin = fuzzLocation(where, id);
    const charger = await this.prisma.charger.create({
      data: { ...input, id, hostId, postcode: normalisePostcode(where.postcode), lat: where.lat, lng: where.lng, publicLat: pin.lat, publicLng: pin.lng, status: 'DRAFT' },
    });
    await this.setGeography(charger.id, where.lat, where.lng);
    return charger;
  }

  async ownCharger(hostId: string, id: string) {
    const c = await this.prisma.charger.findUnique({ where: { id }, include: { pricing: true, availability: true, blackouts: { where: { end: { gt: new Date() } } } } });
    if (!c) throw new NotFoundException('Charger not found.');
    if (c.hostId !== hostId) throw new ForbiddenException('This is not your charger.');
    return c;
  }

  async update(hostId: string, id: string, input: Partial<ChargerInput>) {
    const current = await this.ownCharger(hostId, id);
    const data: Prisma.ChargerUncheckedUpdateInput = { ...input };
    const addressChanged = ['addressLine1', 'addressLine2', 'town', 'postcode'].some((k) => k in input);
    if (addressChanged) {
      const where = await this.locate({ ...current, ...input } as ChargerInput);
      const pin = fuzzLocation(where, id);
      Object.assign(data, { postcode: normalisePostcode(where.postcode), lat: where.lat, lng: where.lng, publicLat: pin.lat, publicLng: pin.lng });
      await this.setGeography(id, where.lat, where.lng);
    }
    return this.prisma.charger.update({ where: { id }, data });
  }

  async setPricing(hostId: string, id: string, p: PricingInput) {
    await this.ownCharger(hostId, id);
    return this.prisma.pricingRule.upsert({ where: { chargerId: id }, create: { ...p, chargerId: id }, update: { ...p } });
  }

  async setAvailability(hostId: string, id: string, rules: WeeklyRule[]) {
    await this.ownCharger(hostId, id);
    await this.prisma.$transaction([
      this.prisma.availabilityRule.deleteMany({ where: { chargerId: id } }),
      this.prisma.availabilityRule.createMany({ data: rules.map((r) => ({ ...r, chargerId: id })) }),
    ]);
    return this.prisma.availabilityRule.findMany({ where: { chargerId: id } });
  }

  async addBlackout(hostId: string, id: string, b: { start: Date; end: Date; reason?: string }) {
    await this.ownCharger(hostId, id);
    if (b.end <= b.start) throw new BadRequestException('The end must be after the start.');
    return this.prisma.blackout.create({ data: { ...b, chargerId: id } });
  }

  /** Go live only when everything a driver needs is in place. Returns what's missing otherwise. */
  async publish(hostId: string, id: string) {
    const c = await this.ownCharger(hostId, id);
    const host = await this.prisma.user.findUniqueOrThrow({ where: { id: hostId } });
    const missing: string[] = [];
    if (!c.pricing) missing.push('Set a price');
    if (!c.availability.length) missing.push('Set when the charger is available');
    if (!c.photos.length) missing.push('Add at least one photo of the charger and parking space');
    if (!c.hasPermission) missing.push('Confirm you own the property or have permission');
    if (env().REQUIRE_HOST_PHONE === 'on' && !host.phoneVerified) missing.push('Verify your phone number');
    if (!host.payoutsEnabled) missing.push('Set up payouts (ID check and bank account)');
    if (missing.length) throw new BadRequestException({ message: 'Your charger is not ready to go live yet.', missing });
    return this.prisma.charger.update({ where: { id }, data: { status: 'LIVE' } });
  }

  async pause(hostId: string, id: string) {
    await this.ownCharger(hostId, id);
    return this.prisma.charger.update({ where: { id }, data: { status: 'PAUSED' } });
  }

  listMine(hostId: string) {
    return this.prisma.charger.findMany({ where: { hostId }, include: { pricing: true }, orderBy: { createdAt: 'desc' } });
  }

  /** Map search: live chargers near a point, nearest first, filtered. */
  async search(q: SearchInput) {
    const point = Prisma.sql`ST_SetSRID(ST_MakePoint(${q.lng}, ${q.lat}), 4326)::geography`;
    const filters: Prisma.Sql[] = [Prisma.sql`c.status = 'LIVE'`, Prisma.sql`ST_DWithin(c.location, ${point}, ${q.radiusM})`];
    if (q.connector) filters.push(Prisma.sql`c.connector = ${q.connector}::"Connector"`);
    if (q.minPowerKw) filters.push(Prisma.sql`c."powerKw" >= ${q.minPowerKw}`);
    if (q.instantOnly) filters.push(Prisma.sql`c."instantBook" = true`);
    if (q.mode) filters.push(Prisma.sql`${q.mode}::"BookingMode" = ANY(c.modes)`);
    if (q.maxPricePence) filters.push(Prisma.sql`p.type = 'KWH' AND p."pricePence" <= ${q.maxPricePence}`);
    if (q.minRating) filters.push(Prisma.sql`COALESCE(c."ratingAvg", 5) >= ${q.minRating}`);
    if (q.start && q.end) {
      filters.push(Prisma.sql`NOT EXISTS (
        SELECT 1 FROM "Booking" b WHERE b."chargerId" = c.id
          AND b.status IN ('REQUESTED','CONFIRMED','CHECKED_IN','CHARGING')
          AND b.start < ${q.end} AND b."end" > ${q.start})`);
    }
    const rows = await this.prisma.$queryRaw<Array<{ id: string; distance: number }>>`
      SELECT c.id, ST_Distance(c.location, ${point}) AS distance
      FROM "Charger" c LEFT JOIN "PricingRule" p ON p."chargerId" = c.id
      WHERE ${Prisma.join(filters, ' AND ')}
      ORDER BY distance ASC
      LIMIT ${q.limit}`;
    if (!rows.length) return [];
    const chargers = await this.prisma.charger.findMany({
      where: { id: { in: rows.map((r) => r.id) } },
      include: { pricing: true, host: { select: hostSelect }, availability: true },
    });
    const byId = new Map(chargers.map((c) => [c.id, c]));
    return rows
      .map((r) => {
        const c = byId.get(r.id);
        if (!c) return null;
        // When a time window is given, also check the host's weekly hours.
        if (q.start && q.end && !checkSlot({ start: q.start, end: q.end }, { rules: c.availability, existing: [] }).ok) return null;
        return { ...publicCharger(c), distanceM: Math.round(Number(r.distance)) };
      })
      .filter(Boolean);
  }

  async publicDetail(id: string) {
    const c = await this.prisma.charger.findUnique({ where: { id }, include: { pricing: true, host: { select: hostSelect }, availability: true } });
    if (!c || !['LIVE', 'PAUSED'].includes(c.status)) throw new NotFoundException('Charger not found.');
    const reviews = await this.prisma.review.findMany({
      where: { chargerId: id, hidden: false },
      include: { author: { select: { firstName: true, avatarUrl: true } } },
      orderBy: { createdAt: 'desc' },
      take: 20,
    });
    return { ...publicCharger(c), availability: c.availability.map(({ dayOfWeek, start, end }) => ({ dayOfWeek, start, end })), reviews };
  }

  /** Busy times for the booking calendar (no driver details). */
  async busy(id: string, from: Date, to: Date) {
    const [bookings, blackouts] = await Promise.all([
      this.prisma.booking.findMany({ where: { chargerId: id, status: { in: ACTIVE_STATUSES }, start: { lt: to }, end: { gt: from } }, select: { start: true, end: true } }),
      this.prisma.blackout.findMany({ where: { chargerId: id, start: { lt: to }, end: { gt: from } }, select: { start: true, end: true } }),
    ]);
    return [...bookings, ...blackouts].sort((a, b) => a.start.getTime() - b.start.getTime());
  }

  /** QR sticker on the charger → which charger the driver is standing at. */
  async byQr(token: string) {
    const c = await this.prisma.charger.findUnique({ where: { qrToken: token }, include: { pricing: true } });
    if (!c) throw new NotFoundException('This QR code is not linked to a charger.');
    return publicCharger(c);
  }

  /**
   * Host rate calculator: suggests a per-kWh price from the host's own electricity cost.
   * Covers the energy, the platform commission and VAT on it, and leaves the host a margin,
   * while staying well under typical public charging prices.
   */
  suggestPrice(input: { tariffPencePerKwh: number; marginPencePerKwh?: number }) {
    const margin = input.marginPencePerKwh ?? 10;
    const beforeCommission = input.tariffPencePerKwh + margin;
    const fees = feeConfig();
    const keep = 1 - (fees.hostCommissionBps / 10_000) * (1 + fees.vatBps / 10_000); // e.g. 3% + VAT → keeps 96.4%
    const suggested = Math.ceil(beforeCommission / keep);
    return {
      suggestedPencePerKwh: suggested,
      hostKeepsPencePerKwh: Math.round(suggested * keep) - input.tariffPencePerKwh,
      note: 'Public slow and fast chargers in the UK usually cost much more per kWh than home tariffs; pricing well below them fills bookings.',
    };
  }
}
