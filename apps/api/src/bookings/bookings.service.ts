import { BadRequestException, ForbiddenException, Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { Booking, BookingMode, BookingStatus, Prisma } from '@prisma/client';
import {
  approvalDeadline,
  cancellationFee,
  checkSlot,
  distanceMetres,
  estimateSession,
  expandRecurrence,
  formatGBP,
  nextStatus,
  splitPayment,
  type BookingEvent,
  type FeeConfig,
  type PricingRule,
} from '@charger/core';
import { feeConfig } from '../config';
import { PrismaService } from '../common/prisma.service';
import { bookingRef } from '../common/util';
import { toCorePricing } from '../chargers/chargers.service';
import { NotificationsService } from '../notifications/notifications.service';
import { OcppService } from '../ocpp/ocpp';
import { PaymentsService } from '../payments/payments.service';
import { PAYMENT_PROVIDER, type PaymentProvider } from '../payments/provider';
import { WalletService } from '../payments/wallet.service';

const HOLD_BUFFER = 1.2; // hold 20% above the estimate in case the session runs a bit higher

export interface QuoteInput {
  chargerId: string;
  vehicleId: string;
  start: Date;
  end: Date;
  startPercent?: number;
}

/** Which car inlets work with which charger. Type 2 sockets need the driver's own cable. */
function connectorFits(charger: string, vehicle: string): boolean {
  if (charger === 'TYPE2_SOCKET' || charger === 'TYPE2_TETHERED') return vehicle === 'TYPE2_SOCKET' || vehicle === 'TYPE2_TETHERED' || vehicle === 'CCS';
  return charger === vehicle;
}

@Injectable()
export class BookingsService {
  private readonly log = new Logger('Bookings');

  constructor(
    private readonly prisma: PrismaService,
    private readonly payments: PaymentsService,
    private readonly wallet: WalletService,
    private readonly notify: NotificationsService,
    @Inject(PAYMENT_PROVIDER) private readonly provider: PaymentProvider,
    private readonly ocpp: OcppService,
  ) {}

  /** Price shown before booking: estimate, fees and the amount that will be held. */
  async quote(driverId: string, q: QuoteInput) {
    const charger = await this.prisma.charger.findUnique({ where: { id: q.chargerId }, include: { pricing: true, availability: true, blackouts: true } });
    if (!charger || charger.status !== 'LIVE' || !charger.pricing) throw new NotFoundException('This charger is not taking bookings right now.');
    const vehicle = await this.prisma.vehicle.findFirst({ where: { id: q.vehicleId, userId: driverId } });
    if (!vehicle) throw new BadRequestException('Choose one of your vehicles.');
    if (!connectorFits(charger.connector, vehicle.connector)) {
      throw new BadRequestException('This charger’s connector does not fit your car.');
    }
    const rule = toCorePricing(charger.pricing);
    const fees = feeConfig();
    const est = estimateSession({
      rule,
      start: q.start,
      end: q.end,
      chargerPowerKw: charger.powerKw,
      vehicleMaxAcKw: vehicle.maxAcKw ?? undefined,
      batteryKwh: vehicle.batteryKwh ?? undefined,
      startPercent: q.startPercent,
    });
    const split = splitPayment(est.chargePence, fees);
    return {
      charger,
      vehicle,
      rule,
      fees,
      estimateKwh: est.kwh,
      estimatePence: est.chargePence,
      driverFeePence: split.driverFeeNetPence + split.driverFeeVatPence,
      totalPence: split.driverTotalPence,
      holdPence: Math.ceil(split.driverTotalPence * HOLD_BUFFER),
      effectivePencePerKwh: est.kwh ? Math.round(split.driverTotalPence / est.kwh) : null,
    };
  }

  async create(driverId: string, input: QuoteInput & { mode: BookingMode; note?: string; planId?: string; skipHoldCheck?: boolean }) {
    const quote = await this.quote(driverId, input);
    const { charger } = quote;
    if (charger.hostId === driverId) throw new BadRequestException('You cannot book your own charger.');
    if (!charger.modes.includes(input.mode) && !(input.mode === 'INSTANT' && charger.instantBook)) {
      throw new BadRequestException('This charger does not take this kind of booking.');
    }
    const customerId = await this.payments.requireCard(driverId);
    const now = new Date();

    const instant = charger.instantBook || input.mode === 'INSTANT';
    const auth = await this.provider.authorize({
      customerId,
      amountPence: quote.holdPence,
      reference: `hold-${charger.id}-${input.start.getTime()}-${driverId}`,
      description: `EVShare booking hold — ${charger.title}`,
    });
    if (auth.status === 'FAILED') throw new BadRequestException(`Your card was declined: ${auth.failureReason ?? 'please try another card'}.`);
    if (auth.status === 'REQUIRES_ACTION') {
      throw new BadRequestException({ message: 'Your bank needs you to confirm this payment.', code: 'REQUIRES_ACTION', actionUrl: auth.actionUrl });
    }

    try {
      const booking = await this.prisma.$transaction(
        async (tx) => {
          // One booking at a time per charger: lock, then re-check for clashes inside the transaction.
          await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${charger.id}))`;
          const existing = await tx.booking.findMany({
            where: { chargerId: charger.id, status: { in: ['REQUESTED', 'CONFIRMED', 'CHECKED_IN', 'CHARGING'] }, start: { lt: new Date(input.end.getTime() + 86_400_000) }, end: { gt: new Date(input.start.getTime() - 86_400_000) } },
            select: { start: true, end: true },
          });
          const check = checkSlot(
            { start: input.start, end: input.end },
            {
              rules: charger.availability,
              existing,
              blackouts: charger.blackouts,
              minMinutes: charger.minMinutes,
              maxMinutes: charger.maxMinutes,
              bufferMinutes: charger.bufferMinutes,
              now: new Date(now.getTime() - 5 * 60_000),
            },
          );
          if (!check.ok) throw new BadRequestException({ message: slotMessage(check.reason), code: check.reason });

          const status: BookingStatus = instant ? 'CONFIRMED' : 'REQUESTED';
          const b = await tx.booking.create({
            data: {
              ref: bookingRef(),
              chargerId: charger.id,
              driverId,
              vehicleId: quote.vehicle.id,
              planId: input.planId,
              mode: input.mode,
              status,
              start: input.start,
              end: input.end,
              approveBy: instant ? null : approvalDeadline(now, input.start),
              estimateKwh: quote.estimateKwh,
              estimatePence: quote.estimatePence,
              holdPence: quote.holdPence,
              pricingSnapshot: quote.rule as unknown as Prisma.InputJsonValue,
              feeSnapshot: quote.fees as unknown as Prisma.InputJsonValue,
              driverNote: input.note,
              events: { create: { to: status, actorId: driverId, note: instant ? 'Instant Book' : undefined } },
              payment: { create: { provider: this.provider.name, providerRef: auth.paymentRef, authorisedPence: quote.holdPence, status: 'AUTHORISED' } },
            },
          });
          return b;
        },
        { timeout: 15_000 },
      );

      await this.afterCreate(booking.id, instant);
      return this.detail(driverId, booking.id);
    } catch (err) {
      await this.provider.void(auth.paymentRef).catch((e) => this.log.error(e));
      throw err;
    }
  }

  private async afterCreate(bookingId: string, instant: boolean) {
    const b = await this.prisma.booking.findUniqueOrThrow({ where: { id: bookingId }, include: { charger: true, driver: true, vehicle: true } });
    const when = fmtWhen(b.start, b.end);
    if (instant) {
      await this.notify.notify(b.charger.hostId, { type: 'BOOKING_CONFIRMED', title: 'New booking', body: `${b.driver.firstName} booked ${b.charger.title} for ${when}.`, data: { bookingId }, channels: ['push', 'email'] });
      await this.notify.notify(b.driverId, { type: 'BOOKING_CONFIRMED', title: 'Booking confirmed', body: `${b.charger.title}, ${when}. Address and access details are in the app.`, data: { bookingId }, channels: ['push', 'email'] });
    } else {
      await this.notify.notify(b.charger.hostId, {
        type: 'BOOKING_REQUEST',
        title: 'New booking request',
        body: `${b.driver.firstName} (${b.vehicle.make ?? ''} ${b.vehicle.registration}) wants ${b.charger.title} for ${when}. Reply YES ${b.ref} or NO ${b.ref}, or tap to answer.`,
        data: { bookingId },
        channels: ['push', 'email', 'sms'],
        actions: [
          { id: 'approve', title: 'Accept' },
          { id: 'decline', title: 'Decline' },
        ],
      });
    }
  }

  // ---- State changes ----

  private async transition(b: Booking, event: BookingEvent, actorId: string | null, data: Prisma.BookingUpdateInput = {}, note?: string) {
    const to = nextStatus(b.status, event);
    const updated = await this.prisma.booking.updateMany({ where: { id: b.id, status: b.status }, data: { ...(data as Prisma.BookingUpdateManyMutationInput), status: to } });
    if (!updated.count) throw new BadRequestException('This booking was just updated. Refresh and try again.');
    await this.prisma.bookingEvent.create({ data: { bookingId: b.id, from: b.status, to, actorId, note } });
    return to;
  }

  private async hostBooking(hostId: string, id: string) {
    const b = await this.prisma.booking.findUnique({ where: { id }, include: { charger: true } });
    if (!b) throw new NotFoundException('Booking not found.');
    if (b.charger.hostId !== hostId) throw new ForbiddenException('This booking is not for your charger.');
    return b;
  }

  async approve(hostId: string, id: string) {
    const b = await this.hostBooking(hostId, id);
    await this.transition(b, 'APPROVE', hostId);
    await this.notify.notify(b.driverId, { type: 'BOOKING_CONFIRMED', title: 'Booking accepted', body: `${b.charger.title}, ${fmtWhen(b.start, b.end)}. The address and access details are now in the app.`, data: { bookingId: id }, channels: ['push', 'email'] });
    return this.detail(hostId, id);
  }

  async decline(hostId: string, id: string, reason?: string) {
    const b = await this.hostBooking(hostId, id);
    await this.transition(b, 'DECLINE', hostId, {}, reason);
    await this.releaseHold(id);
    await this.bumpHostRank(hostId, -0.5);
    await this.notify.notify(b.driverId, { type: 'BOOKING_DECLINED', title: 'Booking not accepted', body: `The host can’t do ${fmtWhen(b.start, b.end)}. Your card hold has been released. Try another charger nearby.`, data: { bookingId: id }, channels: ['push', 'email'] });
    return { ok: true };
  }

  async expire(id: string, reason: 'NO_REPLY' | 'NO_SHOW') {
    const b = await this.prisma.booking.findUniqueOrThrow({ where: { id }, include: { charger: true } });
    if (reason === 'NO_SHOW') {
      const fee = cancellationFee('DRIVER', b.estimatePence, b.start, b.end);
      await this.transition(b, 'EXPIRE', null, { cancellationPence: fee }, 'No-show');
      if (fee > 0) await this.captureCancellationFee(b, fee);
      else await this.releaseHold(id);
      await this.notify.notify(b.driverId, { type: 'BOOKING_NO_SHOW', title: 'Booking missed', body: fee ? `You didn’t check in, so a ${formatGBP(fee)} no-show fee was charged.` : 'You didn’t check in, so the booking has ended.', data: { bookingId: id }, channels: ['push', 'email'] });
      return;
    }
    await this.transition(b, 'EXPIRE', null, {}, 'Host did not reply in time');
    await this.releaseHold(id);
    await this.bumpHostRank(b.charger.hostId, -1);
    await this.notify.notify(b.driverId, { type: 'BOOKING_EXPIRED', title: 'No reply from the host', body: 'Your request timed out and the card hold has been released. Try a charger with Instant Book.', data: { bookingId: id }, channels: ['push'] });
  }

  async cancel(userId: string, id: string, reason?: string) {
    const b = await this.prisma.booking.findUnique({ where: { id }, include: { charger: true } });
    if (!b) throw new NotFoundException('Booking not found.');
    const by = b.driverId === userId ? 'DRIVER' : b.charger.hostId === userId ? 'HOST' : null;
    if (!by) throw new ForbiddenException('This is not your booking.');
    const fee = b.status === 'REQUESTED' ? 0 : cancellationFee(by, b.estimatePence, b.start, new Date());
    await this.transition(b, 'CANCEL', userId, { cancelledBy: by, cancelReason: reason, cancellationPence: fee }, reason);
    if (fee > 0) await this.captureCancellationFee(b, fee);
    else await this.releaseHold(id);
    if (by === 'HOST') await this.bumpHostRank(userId, -2);
    const other = by === 'DRIVER' ? b.charger.hostId : b.driverId;
    await this.notify.notify(other, {
      type: 'BOOKING_CANCELLED',
      title: 'Booking cancelled',
      body: `${by === 'DRIVER' ? 'The driver' : 'The host'} cancelled ${fmtWhen(b.start, b.end)}.${by === 'HOST' ? ' Your card hold has been released.' : ''}`,
      data: { bookingId: id },
      channels: ['push', 'email'],
    });
    return { ok: true, feePence: fee };
  }

  private async releaseHold(bookingId: string) {
    const p = await this.prisma.payment.findUnique({ where: { bookingId } });
    if (!p || p.status !== 'AUTHORISED') return;
    await this.provider.void(p.providerRef);
    await this.prisma.payment.update({ where: { id: p.id }, data: { status: 'VOIDED' } });
  }

  /** Late cancellation / no-show: the host gets the fee less commission; no driver service fee is added. */
  private async captureCancellationFee(b: Booking & { charger: { hostId: string } }, feePence: number) {
    const p = await this.prisma.payment.findUniqueOrThrow({ where: { bookingId: b.id } });
    const fees: FeeConfig = { ...(b.feeSnapshot as unknown as FeeConfig), driverServiceBps: 0, driverServiceMinPence: 0 };
    const split = splitPayment(Math.min(feePence, p.authorisedPence), fees);
    await this.provider.capture(p.providerRef, split.driverTotalPence);
    await this.prisma.$transaction(async (tx) => {
      await tx.payment.update({ where: { id: p.id }, data: { status: 'CAPTURED', capturedPence: split.driverTotalPence, split: split as unknown as Prisma.InputJsonValue } });
      await this.wallet.recordCapture(b.id, split, b.charger.hostId, tx);
      await this.wallet.recordSettle(b.id, split.hostNetPence, b.charger.hostId, tx);
    });
  }

  private async bumpHostRank(hostId: string, delta: number) {
    await this.prisma.user.update({ where: { id: hostId }, data: { hostRankScore: { increment: delta } } });
  }

  // ---- Reading ----

  async listForDriver(driverId: string, scope: 'upcoming' | 'past') {
    const active: BookingStatus[] = ['REQUESTED', 'CONFIRMED', 'CHECKED_IN', 'CHARGING'];
    return this.prisma.booking.findMany({
      where: { driverId, status: scope === 'upcoming' ? { in: active } : { notIn: active } },
      include: { charger: { select: { id: true, title: true, town: true, photos: true, connector: true, powerKw: true } }, session: true },
      orderBy: { start: scope === 'upcoming' ? 'asc' : 'desc' },
      take: 100,
    });
  }

  async listForHost(hostId: string, scope: 'requests' | 'upcoming' | 'past') {
    const where: Prisma.BookingWhereInput = { charger: { hostId } };
    if (scope === 'requests') where.status = 'REQUESTED';
    else if (scope === 'upcoming') where.status = { in: ['CONFIRMED', 'CHECKED_IN', 'CHARGING'] };
    else where.status = { in: ['COMPLETED', 'DISPUTED', 'SETTLED', 'CANCELLED', 'DECLINED', 'EXPIRED'] };
    return this.prisma.booking.findMany({
      where,
      include: {
        charger: { select: { id: true, title: true } },
        driver: { select: { id: true, firstName: true, avatarUrl: true, ratingAvg: true, ratingCount: true } },
        vehicle: { select: { registration: true, make: true, model: true } },
        session: true,
      },
      orderBy: { start: scope === 'past' ? 'desc' : 'asc' },
      take: 100,
    });
  }

  /** Full booking for the driver or host. Address and access notes only once confirmed. */
  async detail(userId: string, id: string) {
    const b = await this.prisma.booking.findUnique({
      where: { id },
      include: {
        charger: { include: { host: { select: { id: true, firstName: true, avatarUrl: true, ratingAvg: true, ratingCount: true } } } },
        driver: { select: { id: true, firstName: true, avatarUrl: true, ratingAvg: true, ratingCount: true } },
        vehicle: true,
        session: true,
        payment: { select: { authorisedPence: true, capturedPence: true, refundedPence: true, status: true, split: true } },
        dispute: true,
        events: { orderBy: { createdAt: 'asc' } },
        reviews: { select: { authorId: true, stars: true } },
      },
    });
    if (!b) throw new NotFoundException('Booking not found.');
    const isDriver = b.driverId === userId;
    const isHost = b.charger.hostId === userId;
    if (!isDriver && !isHost) throw new ForbiddenException('This is not your booking.');
    const revealed = ['CONFIRMED', 'CHECKED_IN', 'CHARGING', 'COMPLETED', 'DISPUTED', 'SETTLED'].includes(b.status);
    const { charger } = b;
    return {
      ...b,
      role: isDriver ? 'DRIVER' : 'HOST',
      charger: {
        id: charger.id,
        title: charger.title,
        photos: charger.photos,
        connector: charger.connector,
        powerKw: charger.powerKw,
        qrEnabled: true,
        smart: this.ocpp.connected(charger.ocppId),
        host: charger.host,
        town: charger.town,
        address: revealed || isHost ? [charger.addressLine1, charger.addressLine2, charger.town, charger.postcode].filter(Boolean).join(', ') : null,
        lat: revealed || isHost ? charger.lat : charger.publicLat,
        lng: revealed || isHost ? charger.lng : charger.publicLng,
        accessNotes: revealed || isHost ? charger.accessNotes : null,
        parkingNotes: charger.parkingNotes,
        houseRules: charger.houseRules,
      },
      canReview: ['COMPLETED', 'SETTLED'].includes(b.status) && !b.reviews.some((r) => r.authorId === userId),
    };
  }

  // ---- Regular neighbour bookings ----

  async createPlan(driverId: string, input: { chargerId: string; vehicleId: string; daysOfWeek: number[]; startTime: string; durationMinutes: number; activeFrom: Date }) {
    const charger = await this.prisma.charger.findUnique({ where: { id: input.chargerId } });
    if (!charger || charger.status !== 'LIVE' || !charger.modes.includes('NEIGHBOUR')) {
      throw new BadRequestException('This charger does not take regular bookings.');
    }
    await this.payments.requireCard(driverId);
    const plan = await this.prisma.recurringPlan.create({ data: { ...input, driverId } });
    const driver = await this.prisma.user.findUniqueOrThrow({ where: { id: driverId } });
    const days = input.daysOfWeek.map((d) => ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d]).join(', ');
    await this.notify.notify(charger.hostId, {
      type: 'PLAN_REQUEST',
      title: 'Regular booking request',
      body: `${driver.firstName} would like to charge every ${days} from ${input.startTime} for ${Math.round(input.durationMinutes / 60)} hours.`,
      data: { planId: plan.id },
      channels: ['push', 'email'],
    });
    return plan;
  }

  async approvePlan(hostId: string, planId: string) {
    const plan = await this.prisma.recurringPlan.findUniqueOrThrow({ where: { id: planId } });
    const charger = await this.prisma.charger.findUniqueOrThrow({ where: { id: plan.chargerId } });
    if (charger.hostId !== hostId) throw new ForbiddenException('This is not your charger.');
    await this.prisma.recurringPlan.update({ where: { id: planId }, data: { approved: true } });
    await this.notify.notify(plan.driverId, { type: 'PLAN_APPROVED', title: 'Regular booking accepted', body: `Your regular slot at ${charger.title} is set. Each session is booked automatically 2 days ahead.`, data: { planId }, channels: ['push', 'email'] });
    await this.materialisePlan(planId);
    return { ok: true };
  }

  async cancelPlan(userId: string, planId: string) {
    const plan = await this.prisma.recurringPlan.findUniqueOrThrow({ where: { id: planId } });
    const charger = await this.prisma.charger.findUniqueOrThrow({ where: { id: plan.chargerId } });
    if (plan.driverId !== userId && charger.hostId !== userId) throw new ForbiddenException('This is not your plan.');
    await this.prisma.recurringPlan.update({ where: { id: planId }, data: { cancelledAt: new Date() } });
    return { ok: true };
  }

  /** Book the next 2 days of an approved plan. Run by the scheduler every hour. */
  async materialisePlan(planId: string) {
    const plan = await this.prisma.recurringPlan.findUniqueOrThrow({ where: { id: planId } });
    if (!plan.approved || plan.cancelledAt || (plan.activeUntil && plan.activeUntil < new Date())) return;
    const from = new Date(Math.max(Date.now(), plan.activeFrom.getTime()));
    const slots = expandRecurrence({ from, daysOfWeek: plan.daysOfWeek, startTime: plan.startTime, durationMinutes: plan.durationMinutes, weeks: 1 }).filter(
      (s) => s.start.getTime() < Date.now() + 2 * 86_400_000,
    );
    for (const slot of slots) {
      const exists = await this.prisma.booking.findFirst({ where: { planId, start: slot.start } });
      if (exists) continue;
      try {
        // Regular bookings were approved once by the host, so each one is confirmed straight away.
        const charger = await this.prisma.charger.findUniqueOrThrow({ where: { id: plan.chargerId } });
        await this.create(plan.driverId, { chargerId: plan.chargerId, vehicleId: plan.vehicleId, start: slot.start, end: slot.end, mode: charger.instantBook ? 'INSTANT' : 'NEIGHBOUR', planId });
        const created = await this.prisma.booking.findFirst({ where: { planId, start: slot.start } });
        if (created?.status === 'REQUESTED') await this.approve(charger.hostId, created.id);
      } catch (err) {
        this.log.warn(`Plan ${planId} slot ${slot.start.toISOString()} skipped: ${(err as Error).message}`);
        await this.notify.notify(plan.driverId, { type: 'PLAN_SKIPPED', title: 'A regular session could not be booked', body: `${fmtWhen(slot.start, slot.end)}: ${(err as Error).message}`, data: { planId } });
      }
    }
  }

  /** Answer a booking request by SMS: "YES CHG-7K2Q9" or "NO CHG-7K2Q9". */
  async answerBySms(fromPhone: string, text: string) {
    const m = /^\s*(YES|Y|NO|N)\s+(CHG-[A-Z0-9]{5})\s*$/i.exec(text);
    if (!m) return 'Reply YES or NO followed by the booking reference, e.g. YES CHG-7K2Q9.';
    const host = await this.prisma.user.findUnique({ where: { phone: fromPhone } });
    const b = await this.prisma.booking.findUnique({ where: { ref: m[2]!.toUpperCase() }, include: { charger: true } });
    if (!host || !b || b.charger.hostId !== host.id) return 'We could not find that booking for your number.';
    if (b.status !== 'REQUESTED') return `That booking is already ${b.status.toLowerCase()}.`;
    if (m[1]!.toUpperCase().startsWith('Y')) {
      await this.approve(host.id, b.id);
      return `Accepted ${b.ref}. The driver has been told.`;
    }
    await this.decline(host.id, b.id, 'Declined by SMS');
    return `Declined ${b.ref}.`;
  }

  /** Used by the session service for the check-in distance rule. */
  distanceToCharger(b: { charger: { lat: number; lng: number } }, lat: number, lng: number) {
    return distanceMetres({ lat, lng }, { lat: b.charger.lat, lng: b.charger.lng });
  }
}

export function pricingFromSnapshot(b: Booking): PricingRule {
  return b.pricingSnapshot as unknown as PricingRule;
}

function slotMessage(reason?: string) {
  switch (reason) {
    case 'OUTSIDE_AVAILABILITY':
      return 'The host isn’t available for all of that time.';
    case 'CLASHES_WITH_BOOKING':
      return 'Someone has already booked part of that time.';
    case 'BLACKOUT':
      return 'The host has blocked out that time.';
    case 'TOO_SHORT':
      return 'That booking is shorter than this host allows.';
    case 'TOO_LONG':
      return 'That booking is longer than this host allows.';
    case 'IN_THE_PAST':
      return 'That time has already passed.';
    default:
      return 'That time is not available.';
  }
}

export function fmtWhen(start: Date, end: Date) {
  const day = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', weekday: 'short', day: 'numeric', month: 'short' });
  const time = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', hour: '2-digit', minute: '2-digit' });
  return `${day.format(start)} ${time.format(start)}–${time.format(end)}`;
}
