import { BadRequestException, Body, Controller, ForbiddenException, Get, HttpCode, Inject, Param, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import type { DisputeStatus, Prisma } from '@prisma/client';
import { AUTO_SETTLE_HOURS, formatGBP, type FeeSplit } from '@charger/core';
import { CurrentUser, Roles, type AuthUser } from '../common/auth';
import { PrismaService } from '../common/prisma.service';
import { ZodPipe } from '../common/zod.pipe';
import { NotificationsService } from '../notifications/notifications.service';
import { PAYMENT_PROVIDER, type PaymentProvider } from '../payments/provider';
import { WalletService } from '../payments/wallet.service';

const REASONS = ['NO_SHOW', 'CHARGER_FAULT', 'BLOCKED', 'OVERSTAY', 'WRONG_AMOUNT', 'DAMAGE', 'OTHER'] as const;
const raiseSchema = z.object({ reason: z.enum(REASONS), description: z.string().min(10).max(2000), evidence: z.array(z.string().url()).max(6).default([]) });
const resolveSchema = z.object({ resolution: z.string().min(5).max(2000), refundPence: z.number().int().min(0).default(0) });

@ApiTags('disputes')
@Controller()
export class DisputesController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly wallet: WalletService,
    private readonly notify: NotificationsService,
    @Inject(PAYMENT_PROVIDER) private readonly provider: PaymentProvider,
  ) {}

  /** Driver or host raises a query within 24 hours of the session ending. Pauses the host's payment. */
  @Post('bookings/:id/dispute')
  async raise(@CurrentUser() u: AuthUser, @Param('id') bookingId: string, @Body(new ZodPipe(raiseSchema)) b: z.infer<typeof raiseSchema>) {
    const booking = await this.prisma.booking.findUnique({ where: { id: bookingId }, include: { charger: true, session: true } });
    if (!booking) throw new BadRequestException('Booking not found.');
    if (booking.driverId !== u.id && booking.charger.hostId !== u.id) throw new ForbiddenException('This is not your booking.');
    if (booking.status !== 'COMPLETED') {
      throw new BadRequestException(`Queries can be raised for ${AUTO_SETTLE_HOURS} hours after a session ends. For anything else, contact support.`);
    }
    const r = await this.prisma.booking.updateMany({ where: { id: bookingId, status: 'COMPLETED' }, data: { status: 'DISPUTED' } });
    if (!r.count) throw new BadRequestException('This booking was just updated. Refresh and try again.');
    await this.prisma.bookingEvent.create({ data: { bookingId, from: 'COMPLETED', to: 'DISPUTED', actorId: u.id, note: b.reason } });
    // Both session photos go with the query automatically.
    const evidence = [...b.evidence, booking.session?.startPhotoUrl, booking.session?.endPhotoUrl].filter((x): x is string => Boolean(x));
    const dispute = await this.prisma.dispute.create({ data: { bookingId, raisedById: u.id, reason: b.reason, description: b.description, evidence } });
    const other = u.id === booking.driverId ? booking.charger.hostId : booking.driverId;
    await this.notify.notify(other, { type: 'DISPUTE_RAISED', title: 'A query was raised', body: `About booking ${booking.ref}. Our team will decide within 48 hours.`, data: { bookingId }, channels: ['push', 'email'] });
    return dispute;
  }

  @Get('bookings/:id/dispute')
  async get(@CurrentUser() u: AuthUser, @Param('id') bookingId: string) {
    const d = await this.prisma.dispute.findUnique({ where: { bookingId }, include: { booking: { include: { charger: { select: { hostId: true } } } } } });
    if (!d) return null;
    if (d.booking.driverId !== u.id && d.booking.charger.hostId !== u.id && !u.roles.some((r) => r === 'SUPPORT' || r === 'ADMIN')) throw new ForbiddenException();
    const { booking, ...rest } = d;
    return rest;
  }

  // ---- Support ----
  @Roles('SUPPORT')
  @Get('admin/disputes')
  queue(@Query('status') status?: DisputeStatus) {
    return this.prisma.dispute.findMany({
      where: { status: status ?? { in: ['OPEN', 'IN_REVIEW'] } },
      include: { booking: { include: { session: true, payment: true, charger: { select: { title: true, hostId: true } }, driver: { select: { firstName: true, lastName: true, email: true } } } }, raisedBy: { select: { firstName: true, lastName: true } } },
      orderBy: { createdAt: 'asc' },
    });
  }

  /**
   * Decide a query: optionally refund the driver (part or all), then release what's left to the host.
   */
  @Roles('SUPPORT')
  @Post('admin/disputes/:id/resolve')
  @HttpCode(200)
  async resolve(@CurrentUser() u: AuthUser, @Param('id') id: string, @Body(new ZodPipe(resolveSchema)) b: z.infer<typeof resolveSchema>) {
    const d = await this.prisma.dispute.findUniqueOrThrow({ where: { id }, include: { booking: { include: { payment: true, charger: true } } } });
    if (d.status === 'RESOLVED') throw new BadRequestException('Already resolved.');
    const payment = d.booking.payment;
    const split = payment?.split as unknown as FeeSplit | undefined;
    if (b.refundPence > 0) {
      if (!payment || !split) throw new BadRequestException('There is no captured payment to refund.');
      if (b.refundPence > payment.capturedPence - payment.refundedPence) throw new BadRequestException('Refund is more than was paid.');
      await this.provider.refund(payment.providerRef, b.refundPence, b.resolution);
    }
    await this.prisma.$transaction(async (tx) => {
      if (b.refundPence > 0 && payment && split) {
        await tx.payment.update({
          where: { id: payment.id },
          data: { refundedPence: { increment: b.refundPence }, status: b.refundPence + payment.refundedPence >= payment.capturedPence ? 'REFUNDED' : 'PARTIALLY_REFUNDED' },
        });
        await this.wallet.recordRefund(d.bookingId, split, b.refundPence, d.booking.charger.hostId, tx);
      }
      if (split) {
        const remaining = await tx.ledgerLine.aggregate({ where: { entry: { ref: d.bookingId }, account: 'HOST_PENDING', userId: d.booking.charger.hostId }, _sum: { amountPence: true } });
        const left = remaining._sum.amountPence ?? 0;
        if (left > 0) await this.wallet.recordSettle(d.bookingId, left, d.booking.charger.hostId, tx);
      }
      await tx.dispute.update({ where: { id }, data: { status: 'RESOLVED', resolution: b.resolution, refundPence: b.refundPence, resolvedById: u.id, resolvedAt: new Date() } });
      await tx.booking.update({ where: { id: d.bookingId }, data: { status: 'SETTLED' } });
      await tx.bookingEvent.create({ data: { bookingId: d.bookingId, from: 'DISPUTED', to: 'SETTLED', actorId: u.id, note: b.resolution } });
      await tx.auditLog.create({ data: { actorId: u.id, action: 'DISPUTE_RESOLVED', target: id, data: { refundPence: b.refundPence } as Prisma.InputJsonValue } });
    });
    const msg = b.refundPence ? `Refund of ${formatGBP(b.refundPence)}. ${b.resolution}` : b.resolution;
    for (const userId of [d.booking.driverId, d.booking.charger.hostId]) {
      await this.notify.notify(userId, { type: 'DISPUTE_RESOLVED', title: `Query on ${d.booking.ref} resolved`, body: msg, data: { bookingId: d.bookingId }, channels: ['push', 'email'] });
    }
    return { ok: true };
  }
}
