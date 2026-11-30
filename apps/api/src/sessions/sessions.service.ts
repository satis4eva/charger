import { BadRequestException, ForbiddenException, Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import {
  AUTO_SETTLE_HOURS,
  canCheckIn,
  formatGBP,
  kwhFromPercent,
  nextStatus,
  priceSession,
  splitPayment,
  type FeeConfig,
  type FeeSplit,
} from '@charger/core';
import { PrismaService } from '../common/prisma.service';
import { pricingFromSnapshot } from '../bookings/bookings.service';
import { IntegrationsService } from '../integrations/integrations.service';
import { NotificationsService } from '../notifications/notifications.service';
import { OcppService } from '../ocpp/ocpp';
import { PAYMENT_PROVIDER, type PaymentProvider } from '../payments/provider';
import { WalletService } from '../payments/wallet.service';

const EARLY_CHECK_IN_MINUTES = 15;

@Injectable()
export class SessionsService {
  private readonly log = new Logger('Sessions');

  constructor(
    private readonly prisma: PrismaService,
    private readonly integrations: IntegrationsService,
    private readonly wallet: WalletService,
    private readonly notify: NotificationsService,
    @Inject(PAYMENT_PROVIDER) private readonly provider: PaymentProvider,
    private readonly ocpp: OcppService,
  ) {
    this.ocpp.onStopped = (bookingId, kwh) => this.end('system', bookingId, { kwh }, 'SYSTEM');
  }

  private async driverBooking(driverId: string, bookingId: string) {
    const b = await this.prisma.booking.findUnique({ where: { id: bookingId }, include: { charger: true, vehicle: true, session: true, payment: true, driver: true } });
    if (!b) throw new NotFoundException('Booking not found.');
    if (b.driverId !== driverId) throw new ForbiddenException('This is not your booking.');
    return b;
  }

  private async move(bookingId: string, from: Prisma.BookingWhereInput['status'], to: string, actorId: string | null, note?: string) {
    const r = await this.prisma.booking.updateMany({ where: { id: bookingId, status: from }, data: { status: to as any } });
    if (!r.count) throw new BadRequestException('This booking was just updated. Refresh and try again.');
    await this.prisma.bookingEvent.create({ data: { bookingId, from: from as any, to: to as any, actorId, note } });
  }

  /** Driver arrives: GPS within 100 m, or scans the QR sticker on the charger. */
  async checkIn(driverId: string, bookingId: string, input: { lat?: number; lng?: number; accuracyM?: number; qrToken?: string }) {
    const b = await this.driverBooking(driverId, bookingId);
    const now = Date.now();
    if (now < b.start.getTime() - EARLY_CHECK_IN_MINUTES * 60_000) throw new BadRequestException(`You can check in from ${EARLY_CHECK_IN_MINUTES} minutes before your start time.`);
    if (now > b.end.getTime()) throw new BadRequestException('This booking has ended.');
    const byQr = input.qrToken && input.qrToken === b.charger.qrToken;
    const byGps = input.lat !== undefined && input.lng !== undefined && canCheckIn({ lat: input.lat, lng: input.lng }, b.charger, input.accuracyM);
    if (!byQr && !byGps) throw new BadRequestException('You need to be at the charger to check in. Scan the QR code on the charger if your location is off.');
    const to = nextStatus(b.status, 'CHECK_IN');
    await this.move(bookingId, b.status, to, driverId, byQr ? 'QR code' : 'GPS');
    await this.prisma.session.upsert({
      where: { bookingId },
      create: { bookingId, checkedInAt: new Date(), checkInLat: input.lat, checkInLng: input.lng },
      update: { checkedInAt: new Date(), checkInLat: input.lat, checkInLng: input.lng },
    });
    await this.notify.notify(b.charger.hostId, { type: 'DRIVER_ARRIVED', title: 'Driver has arrived', body: `${b.driver.firstName} has checked in at ${b.charger.title}.`, data: { bookingId } });
    return { ok: true };
  }

  /**
   * Start: photo of the dashboard, battery % read from it or typed. With a smart charger connected
   * over OCPP the photo is optional: the charger meters the energy and is started remotely.
   */
  async start(driverId: string, bookingId: string, input: { photoUrl?: string; percent?: number }) {
    const b = await this.driverBooking(driverId, bookingId);
    const to = nextStatus(b.status, 'START');
    const smart = this.ocpp.connected(b.charger.ocppId);
    if (!input.photoUrl && !smart) throw new BadRequestException({ message: 'Take a photo of your dashboard to start.', code: 'PHOTO_NEEDED' });
    const readPercent = input.photoUrl ? await this.integrations.readBatteryPercent(input.photoUrl).catch(() => null) : null;
    const percent = input.percent ?? readPercent ?? null;
    if (percent === null && !smart) {
      throw new BadRequestException({ message: 'We could not read the battery level from the photo. Please type it in.', code: 'PERCENT_NEEDED' });
    }
    await this.move(bookingId, b.status, to, driverId);
    await this.prisma.session.update({
      where: { bookingId },
      data: { startedAt: new Date(), startPhotoUrl: input.photoUrl, startPercent: percent, meterSource: smart || b.charger.smartDeviceId ? 'CHARGER_API' : 'PHOTO' },
    });
    let remoteStarted = false;
    if (smart) remoteStarted = await this.ocpp.remoteStart(b.charger.ocppId!, b.ref).catch(() => false);
    await this.notify.notify(b.charger.hostId, {
      type: 'SESSION_STARTED',
      title: 'Charging started',
      body: percent !== null ? `${b.vehicle.registration} started charging at ${percent}%.` : `${b.vehicle.registration} started charging.`,
      data: { bookingId },
    });
    return { ok: true, startPercent: percent, readFromPhoto: input.percent === undefined && readPercent !== null, smartCharger: smart, remoteStarted };
  }

  /** End: photo again, work out kWh and price, take payment, put the host's share in their wallet as pending. */
  async end(userId: string, bookingId: string, input: { photoUrl?: string; percent?: number; kwh?: number }, endedBy: 'DRIVER' | 'SYSTEM' = 'DRIVER') {
    const b = endedBy === 'DRIVER' ? await this.driverBooking(userId, bookingId) : await this.prisma.booking.findUniqueOrThrow({ where: { id: bookingId }, include: { charger: true, vehicle: true, session: true, payment: true, driver: true } });
    if (!b.session?.startedAt) throw new BadRequestException('This session has not started.');
    if (!b.payment) throw new BadRequestException('No payment found for this booking.');
    const to = nextStatus(b.status, 'END');
    const endedAt = new Date();

    // A smart charger's meter beats a photo: stop it remotely and bill what it measured.
    let metered = input.kwh;
    if (metered === undefined) {
      const m = await this.ocpp.meteredKwh(bookingId);
      if (m) {
        if (m.running && b.charger.ocppId) await this.ocpp.remoteStop(b.charger.ocppId, m.running.id).catch(() => false);
        metered = m.kwh;
      }
    }

    let endPercent = input.percent;
    if (endPercent === undefined && input.photoUrl) endPercent = (await this.integrations.readBatteryPercent(input.photoUrl).catch(() => null)) ?? undefined;
    if (endedBy === 'DRIVER' && metered === undefined && endPercent === undefined) {
      throw new BadRequestException({ message: 'We could not read the battery level from the photo. Please type it in.', code: 'PERCENT_NEEDED' });
    }

    const kwh = metered ?? this.kwhFor(b, endPercent, endedAt);
    const rule = pricingFromSnapshot(b);
    const breakdown = priceSession(rule, { bookedStart: b.start, bookedEnd: b.end, startedAt: b.session.startedAt, endedAt, kwh });
    const fees = b.feeSnapshot as unknown as FeeConfig;
    const split = splitPayment(breakdown.totalPence, fees);

    await this.move(bookingId, b.status, to, endedBy === 'DRIVER' ? userId : null, endedBy === 'SYSTEM' ? 'Ended automatically' : undefined);
    await this.prisma.session.update({
      where: { bookingId },
      data: {
        endedAt,
        endPhotoUrl: input.photoUrl,
        endPercent,
        kwh,
        ...(metered !== undefined && input.kwh === undefined ? { meterSource: 'CHARGER_API' as const } : {}),
        chargePence: breakdown.totalPence,
        breakdown: breakdown as unknown as Prisma.InputJsonValue,
        settleAfter: new Date(endedAt.getTime() + AUTO_SETTLE_HOURS * 3_600_000),
      },
    });

    await this.takePayment(b, split);

    const total = formatGBP(split.driverTotalPence);
    await this.notify.notify(b.driverId, {
      type: 'SESSION_COMPLETE',
      title: 'Charging complete',
      body: `${kwh} kWh at ${b.charger.title}. You paid ${total}. Rate your host?`,
      data: { bookingId },
      channels: ['push', 'email'],
      emailHtml: receiptHtml(b.ref, b.charger.title, kwh, breakdown.totalPence, split),
    });
    await this.notify.notify(b.charger.hostId, {
      type: 'SESSION_COMPLETE',
      title: 'Session complete',
      body: `You earned ${formatGBP(split.hostNetPence)} (${kwh} kWh). It will be in your wallet in ${AUTO_SETTLE_HOURS} hours unless there’s a query.`,
      data: { bookingId },
      channels: ['push', 'email'],
    });
    return { ok: true, kwh, breakdown, split };
  }

  private kwhFor(b: { vehicle: { batteryKwh: number | null; maxAcKw: number | null }; charger: { powerKw: number }; session: { startPercent: number | null; startedAt: Date | null } | null }, endPercent: number | undefined, endedAt: Date) {
    const s = b.session!;
    if (b.vehicle.batteryKwh && s.startPercent !== null && endPercent !== undefined) {
      return kwhFromPercent(b.vehicle.batteryKwh, s.startPercent, endPercent);
    }
    // No battery size known: estimate from time × power, the slower of car and charger.
    const hours = (endedAt.getTime() - s.startedAt!.getTime()) / 3_600_000;
    const kw = Math.min(b.charger.powerKw, b.vehicle.maxAcKw ?? b.charger.powerKw) * 0.9;
    return Math.round(hours * kw * 100) / 100;
  }

  private async takePayment(
    b: { id: string; ref: string; driverId: string; charger: { hostId: string; title: string }; payment: { id: string; providerRef: string; authorisedPence: number } | null; driver: { payCustomerId: string | null } },
    split: FeeSplit,
  ) {
    const p = b.payment!;
    const fromHold = Math.min(split.driverTotalPence, p.authorisedPence);
    await this.provider.capture(p.providerRef, fromHold);
    const extra = split.driverTotalPence - fromHold;
    if (extra > 0) {
      if (!b.driver.payCustomerId) throw new Error('Driver has no payment customer');
      const r = await this.provider.chargeOffSession({ customerId: b.driver.payCustomerId, amountPence: extra, reference: `extra-${b.id}`, description: `Charger ${b.ref} — balance above hold` });
      if (r.status === 'FAILED') {
        this.log.error(`Extra charge failed for ${b.ref}: ${r.failureReason}`);
        await this.notify.notify(b.driverId, { type: 'PAYMENT_FAILED', title: 'Payment needs attention', body: `We couldn’t take the last ${formatGBP(extra)} for ${b.ref}. Please update your card.`, data: { bookingId: b.id }, channels: ['push', 'email'] });
      }
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.payment.update({ where: { id: p.id }, data: { status: 'CAPTURED', capturedPence: split.driverTotalPence, split: split as unknown as Prisma.InputJsonValue } });
      await this.wallet.recordCapture(b.id, split, b.charger.hostId, tx);
    });
  }

  /** After 24 hours with no query, the host's earnings become available. Run by the scheduler. */
  async settle(bookingId: string) {
    const b = await this.prisma.booking.findUniqueOrThrow({ where: { id: bookingId }, include: { charger: true, payment: true, session: true } });
    if (b.status !== 'COMPLETED' || !b.payment?.split) return;
    const split = b.payment.split as unknown as FeeSplit;
    await this.prisma.$transaction(async (tx) => {
      const r = await tx.booking.updateMany({ where: { id: bookingId, status: 'COMPLETED' }, data: { status: 'SETTLED' } });
      if (!r.count) return;
      await tx.bookingEvent.create({ data: { bookingId, from: 'COMPLETED', to: 'SETTLED', note: 'Auto-settled' } });
      await tx.session.update({ where: { bookingId }, data: { settledAt: new Date() } });
      await this.wallet.recordSettle(bookingId, split.hostNetPence, b.charger.hostId, tx);
    });
  }
}

function receiptHtml(ref: string, title: string, kwh: number, chargePence: number, split: FeeSplit) {
  const row = (k: string, v: string) => `<tr><td style="padding:4px 0">${k}</td><td align="right">${v}</td></tr>`;
  return `<p>Receipt for booking <b>${ref}</b> at ${title}.</p>
<table width="100%" style="font-size:14px">${row(`Charging (${kwh} kWh)`, formatGBP(chargePence))}${row('Service fee (incl. VAT)', formatGBP(split.driverFeeNetPence + split.driverFeeVatPence))}${row('<b>Total</b>', `<b>${formatGBP(split.driverTotalPence)}</b>`)}</table>
<p style="color:#666;font-size:12px">VAT on the service fee: ${formatGBP(split.driverFeeVatPence)}. Something wrong? Raise a query in the app within 24 hours.</p>`;
}
