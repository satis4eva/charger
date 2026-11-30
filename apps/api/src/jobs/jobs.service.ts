import { unlink } from 'node:fs/promises';
import { join, normalize } from 'node:path';
import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { MIN_WITHDRAWAL_PENCE } from '@charger/core';
import { UPLOAD_DIR } from '../community/uploads.controller';
import { PrismaService } from '../common/prisma.service';
import { BookingsService, fmtWhen } from '../bookings/bookings.service';
import { NotificationsService } from '../notifications/notifications.service';
import { WalletService } from '../payments/wallet.service';
import { SessionsService } from '../sessions/sessions.service';

const NO_SHOW_MINUTES = 30;

/**
 * Time-based work. Each job takes a Postgres advisory lock, so running more than one
 * API instance never does the same job twice.
 */
@Injectable()
export class JobsService {
  private readonly log = new Logger('Jobs');

  constructor(
    private readonly prisma: PrismaService,
    private readonly bookings: BookingsService,
    private readonly sessions: SessionsService,
    private readonly wallet: WalletService,
    private readonly notify: NotificationsService,
  ) {}

  /**
   * Run a job only if no other instance is running it. The lock is held by a transaction,
   * so Postgres releases it automatically when the job ends, even if the process crashes.
   */
  private queue: Promise<void> = Promise.resolve();

  private locked(name: string, fn: () => Promise<void>) {
    // Jobs run one after another in this process, so they never compete for database connections.
    const run = this.queue.then(() => this.runLocked(name, fn));
    this.queue = run.catch(() => undefined);
    return run;
  }

  private async runLocked(name: string, fn: () => Promise<void>) {
    try {
      await this.prisma.$transaction(
        async (tx) => {
          const [{ ok }] = await tx.$queryRaw<Array<{ ok: boolean }>>`SELECT pg_try_advisory_xact_lock(hashtext(${name})) AS ok`;
          if (ok) await fn();
        },
        { maxWait: 30_000, timeout: 10 * 60_000 },
      );
    } catch (err) {
      this.log.error(`${name} failed`, err as Error);
    }
  }

  /** Requests the host didn't answer in time. */
  /** Privacy policy: booking photos and messages are deleted 2 years after the booking. */
  @Cron('15 4 * * *', { timeZone: 'Europe/London' })
  retention() {
    return this.locked('retention', async () => {
      const cutoff = new Date(Date.now() - 730 * 86_400_000);
      // Remove the photo files stored on our own server (S3 copies expire by bucket rule).
      const old = await this.prisma.session.findMany({
        where: { booking: { end: { lt: cutoff } }, OR: [{ startPhotoUrl: { not: null } }, { endPhotoUrl: { not: null } }] },
        select: { startPhotoUrl: true, endPhotoUrl: true },
        take: 5000,
      });
      for (const url of old.flatMap((o) => [o.startPhotoUrl, o.endPhotoUrl])) {
        const key = url?.split('/files/')[1];
        if (!key) continue;
        const file = normalize(join(UPLOAD_DIR, decodeURIComponent(key)));
        if (file.startsWith(UPLOAD_DIR)) await unlink(file).catch(() => undefined);
      }
      const photos = await this.prisma.session.updateMany({
        where: { booking: { end: { lt: cutoff } }, OR: [{ startPhotoUrl: { not: null } }, { endPhotoUrl: { not: null } }] },
        data: { startPhotoUrl: null, endPhotoUrl: null },
      });
      const messages = await this.prisma.message.deleteMany({ where: { booking: { end: { lt: cutoff } } } });
      if (photos.count || messages.count) this.log.log(`Retention: cleared photos on ${photos.count} sessions, deleted ${messages.count} messages`);
    });
  }

  @Cron(CronExpression.EVERY_MINUTE)
  expireRequests() {
    return this.locked('expire-requests', async () => {
      const due = await this.prisma.booking.findMany({ where: { status: 'REQUESTED', approveBy: { lt: new Date() } }, select: { id: true } });
      for (const b of due) await this.bookings.expire(b.id, 'NO_REPLY').catch((e) => this.log.warn(e.message));
    });
  }

  /** Confirmed bookings where the driver never checked in. */
  @Cron(CronExpression.EVERY_5_MINUTES)
  noShows() {
    return this.locked('no-shows', async () => {
      const cutoff = new Date(Date.now() - NO_SHOW_MINUTES * 60_000);
      const due = await this.prisma.booking.findMany({ where: { status: 'CONFIRMED', start: { lt: cutoff } }, select: { id: true } });
      for (const b of due) await this.bookings.expire(b.id, 'NO_SHOW').catch((e) => this.log.warn(e.message));
    });
  }

  /** Reminders 15 minutes before the start and before the end. */
  @Cron(CronExpression.EVERY_MINUTE)
  reminders() {
    return this.locked('reminders', async () => {
      const now = Date.now();
      const windowStart = new Date(now + 14 * 60_000);
      const windowEnd = new Date(now + 15 * 60_000);
      const starting = await this.prisma.booking.findMany({ where: { status: 'CONFIRMED', start: { gte: windowStart, lt: windowEnd } }, include: { charger: true } });
      for (const b of starting) {
        await this.notify.notify(b.driverId, { type: 'REMINDER_START', title: 'Your charge starts in 15 minutes', body: `${b.charger.title}, ${fmtWhen(b.start, b.end)}. Check in when you arrive.`, data: { bookingId: b.id } });
      }
      const ending = await this.prisma.booking.findMany({ where: { status: 'CHARGING', end: { gte: windowStart, lt: windowEnd } }, include: { charger: true } });
      for (const b of ending) {
        await this.notify.notify(b.driverId, { type: 'REMINDER_END', title: '15 minutes left', body: `Please unplug and end the session by ${fmtWhen(b.end, b.end).split(' ').pop()} to avoid an overstay fee.`, data: { bookingId: b.id } });
      }
    });
  }

  /** Sessions still running long after the booking ended (driver forgot to end) are closed automatically. */
  @Cron(CronExpression.EVERY_10_MINUTES)
  autoEnd() {
    return this.locked('auto-end', async () => {
      const due = await this.prisma.booking.findMany({ where: { status: 'CHARGING', end: { lt: new Date(Date.now() - 3 * 3_600_000) } }, select: { id: true } });
      for (const b of due) await this.sessions.end('system', b.id, {}, 'SYSTEM').catch((e) => this.log.warn(e.message));
    });
  }

  /** 24 hours after a session with no query, the host's money becomes available. */
  @Cron(CronExpression.EVERY_10_MINUTES)
  settle() {
    return this.locked('settle', async () => {
      const due = await this.prisma.booking.findMany({ where: { status: 'COMPLETED', session: { settleAfter: { lt: new Date() } } }, select: { id: true } });
      for (const b of due) await this.sessions.settle(b.id).catch((e) => this.log.warn(e.message));
    });
  }

  /** Book upcoming slots for approved regular (neighbour) plans. */
  @Cron(CronExpression.EVERY_HOUR)
  recurring() {
    return this.locked('recurring', async () => {
      const plans = await this.prisma.recurringPlan.findMany({ where: { approved: true, cancelledAt: null }, select: { id: true } });
      for (const p of plans) await this.bookings.materialisePlan(p.id);
    });
  }

  /** Weekly automatic payouts for hosts who turned them on (Mondays 09:00 UK). */
  @Cron('0 9 * * 1', { timeZone: 'Europe/London' })
  weeklyPayouts() {
    return this.locked('weekly-payouts', async () => {
      const hosts = await this.prisma.user.findMany({ where: { autoPayout: true, payoutsEnabled: true }, select: { id: true } });
      for (const h of hosts) {
        const { availablePence } = await this.wallet.balances(h.id);
        if (availablePence >= MIN_WITHDRAWAL_PENCE) await this.wallet.withdraw(h.id).catch((e) => this.log.warn(e.message));
      }
    });
  }

  /** Housekeeping: old one-time codes. */
  @Cron(CronExpression.EVERY_DAY_AT_3AM)
  cleanup() {
    return this.locked('cleanup', async () => {
      await this.prisma.otpCode.deleteMany({ where: { expiresAt: { lt: new Date() } } });
      await this.prisma.refreshToken.deleteMany({ where: { expiresAt: { lt: new Date() } } });
    });
  }
}
