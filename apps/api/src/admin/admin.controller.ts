import { Body, Controller, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import type { BookingStatus, ChargerStatus, Prisma, Role } from '@prisma/client';
import { CurrentUser, Roles, type AuthUser } from '../common/auth';
import { PrismaService } from '../common/prisma.service';
import { ZodPipe } from '../common/zod.pipe';
import { NotificationsService } from '../notifications/notifications.service';

const roleSchema = z.object({ roles: z.array(z.enum(['DRIVER', 'HOST', 'SUPPORT', 'ADMIN'])).min(1) });
const chargerStatusSchema = z.object({ status: z.enum(['LIVE', 'PAUSED', 'SUSPENDED']), note: z.string().max(500).optional() });
const settingSchema = z.object({ value: z.unknown() });

/** Admin console (staff only). DBS Group platform admins and support agents. */
@ApiTags('admin')
@Controller('admin')
@Roles('SUPPORT')
export class AdminController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notify: NotificationsService,
  ) {}

  @Get('stats')
  async stats(@Query('days') daysRaw?: string) {
    const days = Math.min(Number(daysRaw) || 30, 365);
    const since = new Date(Date.now() - days * 86_400_000);
    const [users, hosts, liveChargers, bookings, completed, revenue, gmv, openDisputes, byDay] = await Promise.all([
      this.prisma.user.count({ where: { deletedAt: null } }),
      this.prisma.user.count({ where: { roles: { has: 'HOST' }, deletedAt: null } }),
      this.prisma.charger.count({ where: { status: 'LIVE' } }),
      this.prisma.booking.count({ where: { createdAt: { gte: since } } }),
      this.prisma.booking.count({ where: { createdAt: { gte: since }, status: { in: ['COMPLETED', 'SETTLED'] } } }),
      this.prisma.ledgerLine.aggregate({ where: { account: 'PLATFORM_REVENUE', entry: { createdAt: { gte: since } } }, _sum: { amountPence: true } }),
      this.prisma.payment.aggregate({ where: { createdAt: { gte: since }, status: { in: ['CAPTURED', 'PARTIALLY_REFUNDED'] } }, _sum: { capturedPence: true } }),
      this.prisma.dispute.count({ where: { status: { in: ['OPEN', 'IN_REVIEW'] } } }),
      this.prisma.$queryRaw<Array<{ day: Date; bookings: bigint; kwh: number | null }>>`
        SELECT date_trunc('day', b."createdAt") AS day, COUNT(*)::bigint AS bookings, SUM(s.kwh) AS kwh
        FROM "Booking" b LEFT JOIN "Session" s ON s."bookingId" = b.id
        WHERE b."createdAt" >= ${since} GROUP BY 1 ORDER BY 1`,
    ]);
    return {
      users,
      hosts,
      liveChargers,
      bookings,
      completed,
      completionRate: bookings ? completed / bookings : null,
      platformRevenuePence: revenue._sum.amountPence ?? 0,
      grossPence: gmv._sum.capturedPence ?? 0,
      openDisputes,
      byDay: byDay.map((r) => ({ day: r.day, bookings: Number(r.bookings), kwh: r.kwh ?? 0 })),
    };
  }

  @Get('users')
  users(@Query('q') q?: string, @Query('role') role?: Role, @Query('skip') skip = '0') {
    const where: Prisma.UserWhereInput = { deletedAt: null };
    if (q) where.OR = [{ email: { contains: q, mode: 'insensitive' } }, { firstName: { contains: q, mode: 'insensitive' } }, { lastName: { contains: q, mode: 'insensitive' } }, { phone: { contains: q } }];
    if (role) where.roles = { has: role };
    return this.prisma.user.findMany({
      where,
      select: { id: true, email: true, phone: true, firstName: true, lastName: true, roles: true, kycStatus: true, payoutsEnabled: true, ratingAvg: true, ratingCount: true, suspendedAt: true, createdAt: true },
      orderBy: { createdAt: 'desc' },
      skip: Number(skip),
      take: 50,
    });
  }

  @Get('users/:id')
  user(@Param('id') id: string) {
    return this.prisma.user.findUniqueOrThrow({
      where: { id },
      include: { vehicles: true, chargers: { include: { pricing: true } }, driverBookings: { take: 20, orderBy: { createdAt: 'desc' } }, payouts: { take: 20, orderBy: { createdAt: 'desc' } } },
    });
  }

  @Roles('ADMIN')
  @Patch('users/:id/roles')
  async setRoles(@CurrentUser() me: AuthUser, @Param('id') id: string, @Body(new ZodPipe(roleSchema)) b: z.infer<typeof roleSchema>) {
    await this.audit(me.id, 'USER_ROLES', id, b);
    return this.prisma.user.update({ where: { id }, data: { roles: b.roles } });
  }

  @Post('users/:id/suspend')
  @HttpCode(200)
  async suspend(@CurrentUser() me: AuthUser, @Param('id') id: string, @Body() b: { reason?: string }) {
    await this.prisma.$transaction([
      this.prisma.user.update({ where: { id }, data: { suspendedAt: new Date() } }),
      this.prisma.refreshToken.updateMany({ where: { userId: id }, data: { revokedAt: new Date() } }),
      this.prisma.charger.updateMany({ where: { hostId: id, status: 'LIVE' }, data: { status: 'SUSPENDED' } }),
    ]);
    await this.audit(me.id, 'USER_SUSPENDED', id, b);
    return { ok: true };
  }

  @Post('users/:id/unsuspend')
  @HttpCode(200)
  async unsuspend(@CurrentUser() me: AuthUser, @Param('id') id: string) {
    await this.prisma.user.update({ where: { id }, data: { suspendedAt: null } });
    await this.audit(me.id, 'USER_UNSUSPENDED', id);
    return { ok: true };
  }

  @Get('chargers')
  chargers(@Query('status') status?: ChargerStatus, @Query('q') q?: string) {
    const where: Prisma.ChargerWhereInput = {};
    if (status) where.status = status;
    if (q) where.OR = [{ title: { contains: q, mode: 'insensitive' } }, { postcode: { contains: q, mode: 'insensitive' } }, { town: { contains: q, mode: 'insensitive' } }];
    return this.prisma.charger.findMany({ where, include: { host: { select: { id: true, firstName: true, lastName: true, email: true } }, pricing: true }, orderBy: { createdAt: 'desc' }, take: 100 });
  }

  @Patch('chargers/:id/status')
  async chargerStatus(@CurrentUser() me: AuthUser, @Param('id') id: string, @Body(new ZodPipe(chargerStatusSchema)) b: z.infer<typeof chargerStatusSchema>) {
    const c = await this.prisma.charger.update({ where: { id }, data: { status: b.status } });
    await this.audit(me.id, 'CHARGER_STATUS', id, b);
    if (b.note) await this.notify.notify(c.hostId, { type: 'LISTING_STATUS', title: `Listing ${b.status.toLowerCase()}`, body: b.note, channels: ['push', 'email'] });
    return c;
  }

  @Get('bookings')
  bookings(@Query('status') status?: BookingStatus, @Query('q') q?: string) {
    const where: Prisma.BookingWhereInput = {};
    if (status) where.status = status;
    if (q) where.ref = { contains: q.toUpperCase() };
    return this.prisma.booking.findMany({
      where,
      include: { charger: { select: { title: true, town: true } }, driver: { select: { firstName: true, lastName: true } }, payment: true, session: true },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }

  @Get('bookings/:id')
  booking(@Param('id') id: string) {
    return this.prisma.booking.findUniqueOrThrow({
      where: { id },
      include: { charger: true, driver: true, vehicle: true, session: true, payment: true, events: true, messages: true, dispute: true, reviews: true },
    });
  }

  @Get('payouts')
  payouts(@Query('status') status?: 'REQUESTED' | 'PROCESSING' | 'PAID' | 'FAILED') {
    return this.prisma.payout.findMany({ where: status ? { status } : {}, include: { host: { select: { firstName: true, lastName: true, email: true } } }, orderBy: { createdAt: 'desc' }, take: 100 });
  }

  /** Money owed to HMRC and held for hosts: a quick check that the books balance. */
  @Roles('ADMIN')
  @Get('ledger/summary')
  async ledger() {
    const rows = await this.prisma.ledgerLine.groupBy({ by: ['account'], _sum: { amountPence: true } });
    const total = rows.reduce((a, r) => a + (r._sum.amountPence ?? 0), 0);
    return { accounts: rows.map((r) => ({ account: r.account, pence: r._sum.amountPence ?? 0 })), balanced: total === 0 };
  }

  /** HMRC digital platform reporting: each seller's earnings for a calendar year. */
  @Roles('ADMIN')
  @Get('reports/seller-earnings')
  sellerEarnings(@Query('year') year: string) {
    const y = Number(year) || new Date().getFullYear() - 1;
    return this.prisma.$queryRaw`
      SELECT u.id, u."firstName", u."lastName", u.email, COUNT(DISTINCT e.ref)::int AS sessions, SUM(l."amountPence")::int AS "earnedPence"
      FROM "LedgerLine" l JOIN "LedgerEntry" e ON e.id = l."entryId" JOIN "User" u ON u.id = l."userId"
      WHERE l.account = 'HOST_PENDING' AND l."amountPence" > 0 AND EXTRACT(YEAR FROM e."createdAt") = ${y}
      GROUP BY u.id ORDER BY "earnedPence" DESC`;
  }

  @Roles('ADMIN')
  @Get('settings')
  settings() {
    return this.prisma.platformSetting.findMany();
  }

  @Roles('ADMIN')
  @Patch('settings/:key')
  async setSetting(@CurrentUser() me: AuthUser, @Param('key') key: string, @Body(new ZodPipe(settingSchema)) b: z.infer<typeof settingSchema>) {
    await this.audit(me.id, 'SETTING', key, b);
    return this.prisma.platformSetting.upsert({ where: { key }, create: { key, value: b.value as Prisma.InputJsonValue }, update: { value: b.value as Prisma.InputJsonValue } });
  }

  @Roles('ADMIN')
  @Get('audit')
  auditLog() {
    return this.prisma.auditLog.findMany({ orderBy: { createdAt: 'desc' }, take: 200, include: { actor: { select: { firstName: true, lastName: true } } } });
  }

  private audit(actorId: string, action: string, target?: string, data?: unknown) {
    return this.prisma.auditLog.create({ data: { actorId, action, target, data: (data ?? {}) as Prisma.InputJsonValue } });
  }
}
