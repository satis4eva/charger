import { Controller, Get, Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AdminController } from './admin/admin.controller';
import { AuthController } from './auth/auth.controller';
import { AuthService } from './auth/auth.service';
import { BookingsController } from './bookings/bookings.controller';
import { BookingsService } from './bookings/bookings.service';
import { ChargersController } from './chargers/chargers.controller';
import { ChargersService } from './chargers/chargers.service';
import { JwtAuthGuard, Public } from './common/auth';
import { ErrorsFilter } from './common/errors.filter';
import { PrismaModule, PrismaService } from './common/prisma.service';
import { CommunityMapController, CommunityMapService } from './community/community-map';
import { DisputesController } from './community/disputes.controller';
import { ChatGateway, MessagesController, MessagesService } from './community/messages';
import { ReviewsController } from './community/reviews.controller';
import { UploadsController } from './community/uploads.controller';
import { IntegrationsModule } from './integrations/integrations.service';
import { JobsService } from './jobs/jobs.service';
import { NotificationsModule } from './notifications/notifications.service';
import { OcppController, OcppService } from './ocpp/ocpp';
import { PaymentsModule } from './payments/payments.module';
import { PublicChargersController, PublicChargersService } from './public-chargers/public-chargers';
import { SessionsController } from './sessions/sessions.controller';
import { SessionsService } from './sessions/sessions.service';
import { UsersController } from './users/users.controller';

@Controller()
class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Public()
  @Get('health')
  async health() {
    await this.prisma.$queryRaw`SELECT 1`;
    return { ok: true, time: new Date().toISOString() };
  }
}

@Module({
  imports: [
    PrismaModule,
    NotificationsModule,
    IntegrationsModule,
    PaymentsModule,
    JwtModule.register({ global: true }),
    ScheduleModule.forRoot(),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 120 }]),
  ],
  controllers: [
    HealthController,
    AuthController,
    UsersController,
    ChargersController,
    BookingsController,
    SessionsController,
    ReviewsController,
    MessagesController,
    DisputesController,
    UploadsController,
    AdminController,
    PublicChargersController,
    CommunityMapController,
    OcppController,
  ],
  providers: [
    AuthService,
    ChargersService,
    BookingsService,
    SessionsService,
    MessagesService,
    ChatGateway,
    JobsService,
    PublicChargersService,
    CommunityMapService,
    OcppService,
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_FILTER, useClass: ErrorsFilter },
  ],
})
export class AppModule {}
