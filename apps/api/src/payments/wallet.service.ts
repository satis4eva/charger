import { BadRequestException, Inject, Injectable, Logger } from '@nestjs/common';
import {
  captureLines,
  formatGBP,
  MIN_WITHDRAWAL_PENCE,
  payoutLines,
  refundLines,
  settleLines,
  type FeeSplit,
  type LedgerLine,
} from '@charger/core';
import type { LedgerAccount, Prisma } from '@prisma/client';
import { PrismaService } from '../common/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PAYMENT_PROVIDER, type PaymentProvider } from './provider';

/** Host wallets, built from the double-entry ledger. */
@Injectable()
export class WalletService {
  private readonly log = new Logger('Wallet');

  constructor(
    private readonly prisma: PrismaService,
    private readonly notify: NotificationsService,
    @Inject(PAYMENT_PROVIDER) private readonly provider: PaymentProvider,
  ) {}

  async record(kind: string, ref: string, lines: LedgerLine[], tx: Prisma.TransactionClient = this.prisma) {
    await tx.ledgerEntry.create({
      data: {
        kind,
        ref,
        lines: { create: lines.map((l) => ({ account: l.account as LedgerAccount, amountPence: l.amountPence, userId: l.userId })) },
      },
    });
  }

  recordCapture(bookingId: string, split: FeeSplit, hostId: string, tx?: Prisma.TransactionClient) {
    return this.record('CAPTURE', bookingId, captureLines(split, hostId), tx);
  }

  recordSettle(bookingId: string, hostNetPence: number, hostId: string, tx?: Prisma.TransactionClient) {
    return this.record('SETTLE', bookingId, settleLines(hostNetPence, hostId), tx);
  }

  recordRefund(bookingId: string, split: FeeSplit, refundPence: number, hostId: string, tx?: Prisma.TransactionClient) {
    return this.record('REFUND', bookingId, refundLines(split, refundPence, hostId), tx);
  }

  async balances(userId: string) {
    const rows = await this.prisma.ledgerLine.groupBy({
      by: ['account'],
      where: { userId, account: { in: ['HOST_PENDING', 'HOST_AVAILABLE', 'HOST_PAYOUT'] } },
      _sum: { amountPence: true },
    });
    const get = (a: LedgerAccount) => rows.find((r) => r.account === a)?._sum.amountPence ?? 0;
    return { pendingPence: get('HOST_PENDING'), availablePence: get('HOST_AVAILABLE'), paidOutPence: get('HOST_PAYOUT') };
  }

  async history(userId: string, take = 50) {
    return this.prisma.ledgerLine.findMany({
      where: { userId },
      include: { entry: true },
      orderBy: { entry: { createdAt: 'desc' } },
      take,
    });
  }

  /** Earnings by month for the host dashboard and the yearly tax summary. */
  async earningsByMonth(userId: string, year: number) {
    const rows = await this.prisma.$queryRaw<Array<{ month: number; pence: bigint }>>`
      SELECT EXTRACT(MONTH FROM e."createdAt")::int AS month, SUM(l."amountPence")::bigint AS pence
      FROM "LedgerLine" l JOIN "LedgerEntry" e ON e.id = l."entryId"
      WHERE l."userId" = ${userId} AND l.account = 'HOST_PENDING' AND l."amountPence" > 0
        AND EXTRACT(YEAR FROM e."createdAt") = ${year}
      GROUP BY 1 ORDER BY 1`;
    return rows.map((r) => ({ month: r.month, pence: Number(r.pence) }));
  }

  async withdraw(userId: string, amountPence?: number) {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    if (!user.payPayeeId || !user.payoutsEnabled) {
      throw new BadRequestException('Finish setting up payouts (ID check and bank account) before withdrawing.');
    }
    const { availablePence } = await this.balances(userId);
    const amount = amountPence ?? availablePence;
    if (amount < MIN_WITHDRAWAL_PENCE) throw new BadRequestException(`The minimum withdrawal is ${formatGBP(MIN_WITHDRAWAL_PENCE)}.`);
    if (amount > availablePence) throw new BadRequestException(`You can withdraw up to ${formatGBP(availablePence)}.`);

    const payout = await this.prisma.$transaction(async (tx) => {
      const p = await tx.payout.create({ data: { hostId: userId, amountPence: amount, status: 'PROCESSING' } });
      await this.record('PAYOUT', p.id, payoutLines(amount, userId), tx);
      return p;
    });

    try {
      const r = await this.provider.payout({ payeeId: user.payPayeeId, amountPence: amount, reference: payout.id });
      await this.prisma.payout.update({
        where: { id: payout.id },
        data: { providerRef: r.payoutRef, status: r.status, paidAt: r.status === 'PAID' ? new Date() : null },
      });
      if (r.status === 'FAILED') await this.reversePayout(payout.id, 'The bank rejected the payment');
    } catch (err) {
      this.log.error(err);
      await this.reversePayout(payout.id, 'Payout could not be sent');
      throw new BadRequestException('We could not send your payout. Your balance has not changed — please try again later.');
    }
    return this.prisma.payout.findUniqueOrThrow({ where: { id: payout.id } });
  }

  /** Put the money back in the host's available balance when a payout fails. */
  async reversePayout(payoutId: string, reason: string) {
    const p = await this.prisma.payout.findUniqueOrThrow({ where: { id: payoutId } });
    if (p.status === 'FAILED') return;
    await this.prisma.$transaction(async (tx) => {
      await tx.payout.update({ where: { id: payoutId }, data: { status: 'FAILED', failure: reason } });
      await this.record('PAYOUT_REVERSAL', payoutId, payoutLines(-p.amountPence, p.hostId), tx);
    });
    await this.notify.notify(p.hostId, {
      type: 'PAYOUT_FAILED',
      title: 'Payout failed',
      body: `${formatGBP(p.amountPence)} is back in your EVShare wallet. ${reason}.`,
      channels: ['push', 'email'],
    });
  }
}
