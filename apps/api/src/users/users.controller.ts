import { BadRequestException, Body, Controller, Delete, Get, HttpCode, Param, Patch, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { CONNECTORS } from '@charger/core';
import { CurrentUser, type AuthUser } from '../common/auth';
import { PrismaService } from '../common/prisma.service';
import { normaliseReg } from '../common/util';
import { ZodPipe } from '../common/zod.pipe';
import { AuthService, toPublicUser } from '../auth/auth.service';
import { IntegrationsService } from '../integrations/integrations.service';

const profileSchema = z.object({
  firstName: z.string().min(1).max(60).optional(),
  lastName: z.string().min(1).max(60).optional(),
  avatarUrl: z.string().url().optional(),
  autoPayout: z.boolean().optional(),
});

const vehicleSchema = z.object({
  registration: z.string().min(2).max(10),
  make: z.string().max(60).optional(),
  model: z.string().max(60).optional(),
  connector: z.enum(CONNECTORS).default('TYPE2_SOCKET'),
  batteryKwh: z.number().positive().max(250).optional(),
  maxAcKw: z.number().positive().max(43).optional(),
  isDefault: z.boolean().optional(),
});

@ApiTags('me')
@Controller('me')
export class UsersController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auth: AuthService,
    private readonly integrations: IntegrationsService,
  ) {}

  @Get()
  async me(@CurrentUser() u: AuthUser) {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: u.id } });
    const unread = await this.prisma.notification.count({ where: { userId: u.id, readAt: null } });
    return { ...toPublicUser(user), autoPayout: user.autoPayout, referralCode: user.referralCode, ratingAvg: user.ratingAvg, ratingCount: user.ratingCount, unreadNotifications: unread };
  }

  @Patch()
  async update(@CurrentUser() u: AuthUser, @Body(new ZodPipe(profileSchema)) b: z.infer<typeof profileSchema>) {
    return toPublicUser(await this.prisma.user.update({ where: { id: u.id }, data: b }));
  }

  /** Turn on hosting for this account. Same account, both roles. Returns fresh tokens with the new role. */
  @Post('become-host')
  @HttpCode(200)
  async becomeHost(@CurrentUser() u: AuthUser) {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: u.id } });
    const updated = user.roles.includes('HOST') ? user : await this.prisma.user.update({ where: { id: u.id }, data: { roles: { push: 'HOST' } } });
    return this.auth.issue(updated);
  }

  @Post('push-token')
  @HttpCode(200)
  async pushToken(@CurrentUser() u: AuthUser, @Body(new ZodPipe(z.object({ token: z.string().startsWith('ExponentPushToken') }))) b: { token: string }) {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: u.id } });
    if (!user.pushTokens.includes(b.token)) {
      await this.prisma.user.update({ where: { id: u.id }, data: { pushTokens: [...user.pushTokens, b.token].slice(-5) } });
    }
    return { ok: true };
  }

  @Get('notifications')
  notifications(@CurrentUser() u: AuthUser) {
    return this.prisma.notification.findMany({ where: { userId: u.id }, orderBy: { createdAt: 'desc' }, take: 50 });
  }

  @Post('notifications/read')
  @HttpCode(200)
  async readAll(@CurrentUser() u: AuthUser) {
    await this.prisma.notification.updateMany({ where: { userId: u.id, readAt: null }, data: { readAt: new Date() } });
    return { ok: true };
  }

  /** UK GDPR right to erasure: anonymise the account, keep financial records the law requires. */
  @Delete()
  async deleteAccount(@CurrentUser() u: AuthUser) {
    const active = await this.prisma.booking.count({
      where: { OR: [{ driverId: u.id }, { charger: { hostId: u.id } }], status: { in: ['REQUESTED', 'CONFIRMED', 'CHECKED_IN', 'CHARGING', 'COMPLETED', 'DISPUTED'] } },
    });
    if (active) throw new BadRequestException('Finish or cancel your open bookings before deleting your account.');
    await this.prisma.$transaction([
      this.prisma.charger.updateMany({ where: { hostId: u.id }, data: { status: 'PAUSED' } }),
      this.prisma.refreshToken.updateMany({ where: { userId: u.id }, data: { revokedAt: new Date() } }),
      this.prisma.chargingRequest.deleteMany({ where: { userId: u.id } }),
      this.prisma.user.update({
        where: { id: u.id },
        data: { email: `deleted+${u.id}@charger.invalid`, phone: null, firstName: 'Deleted', lastName: 'user', avatarUrl: null, passwordHash: null, pushTokens: [], deletedAt: new Date() },
      }),
    ]);
    return { ok: true };
  }

  // ---- Vehicles ----
  @Get('vehicles')
  vehicles(@CurrentUser() u: AuthUser) {
    return this.prisma.vehicle.findMany({ where: { userId: u.id }, orderBy: { createdAt: 'asc' } });
  }

  /** Look up a number plate before adding the car (fills in make and connector). */
  @Get('vehicles/lookup/:reg')
  lookup(@Param('reg') reg: string) {
    return this.integrations.vehicle(reg);
  }

  @Post('vehicles')
  async addVehicle(@CurrentUser() u: AuthUser, @Body(new ZodPipe(vehicleSchema)) b: z.infer<typeof vehicleSchema>) {
    const count = await this.prisma.vehicle.count({ where: { userId: u.id } });
    const isDefault = b.isDefault ?? count === 0;
    if (isDefault) await this.prisma.vehicle.updateMany({ where: { userId: u.id }, data: { isDefault: false } });
    return this.prisma.vehicle.create({ data: { ...b, registration: normaliseReg(b.registration), isDefault, userId: u.id } });
  }

  @Patch('vehicles/:id')
  async updateVehicle(@CurrentUser() u: AuthUser, @Param('id') id: string, @Body(new ZodPipe(vehicleSchema.partial())) b: Partial<z.infer<typeof vehicleSchema>>) {
    await this.prisma.vehicle.findFirstOrThrow({ where: { id, userId: u.id } });
    if (b.isDefault) await this.prisma.vehicle.updateMany({ where: { userId: u.id }, data: { isDefault: false } });
    return this.prisma.vehicle.update({ where: { id }, data: { ...b, registration: b.registration ? normaliseReg(b.registration) : undefined } });
  }

  @Delete('vehicles/:id')
  async removeVehicle(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    await this.prisma.vehicle.deleteMany({ where: { id, userId: u.id } });
    return { ok: true };
  }
}
