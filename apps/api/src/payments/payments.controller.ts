import { Body, Controller, Get, Headers, HttpCode, Inject, Logger, Post, Query, Req } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import type { Request } from 'express';
import { CurrentUser, Public, Roles, type AuthUser } from '../common/auth';
import { PrismaService } from '../common/prisma.service';
import { ZodPipe } from '../common/zod.pipe';
import { PaymentsService } from './payments.service';
import { PAYMENT_PROVIDER, type PaymentProvider } from './provider';
import { WalletService } from './wallet.service';

@ApiTags('payments')
@Controller()
export class PaymentsController {
  private readonly log = new Logger('PaymentsWebhook');

  constructor(
    private readonly payments: PaymentsService,
    private readonly wallet: WalletService,
    private readonly prisma: PrismaService,
    @Inject(PAYMENT_PROVIDER) private readonly provider: PaymentProvider,
  ) {}

  // ---- Driver cards ----
  @Get('me/cards')
  cards(@CurrentUser() u: AuthUser) {
    return this.payments.cards(u.id);
  }

  @Post('me/cards/setup')
  cardSetup(@CurrentUser() u: AuthUser) {
    return this.payments.startCardSetup(u.id);
  }

  // ---- Host payouts ----
  @Post('me/payouts/onboarding')
  @Roles('HOST')
  onboarding(@CurrentUser() u: AuthUser) {
    return this.payments.startPayeeOnboarding(u.id);
  }

  @Get('me/payouts/status')
  @Roles('HOST')
  payeeStatus(@CurrentUser() u: AuthUser) {
    return this.payments.refreshPayee(u.id);
  }

  @Get('me/wallet')
  @Roles('HOST')
  async walletSummary(@CurrentUser() u: AuthUser) {
    const [balances, history, payouts] = await Promise.all([
      this.wallet.balances(u.id),
      this.wallet.history(u.id, 30),
      this.prisma.payout.findMany({ where: { hostId: u.id }, orderBy: { createdAt: 'desc' }, take: 20 }),
    ]);
    return { ...balances, history, payouts };
  }

  @Get('me/earnings')
  @Roles('HOST')
  earnings(@CurrentUser() u: AuthUser, @Query('year') year?: string) {
    return this.wallet.earningsByMonth(u.id, Number(year) || new Date().getFullYear());
  }

  @Post('me/payouts')
  @Roles('HOST')
  withdraw(@CurrentUser() u: AuthUser, @Body(new ZodPipe(z.object({ amountPence: z.number().int().positive().optional() }))) b: { amountPence?: number }) {
    return this.wallet.withdraw(u.id, b.amountPence);
  }

  // ---- Gateway webhooks ----
  @Public()
  @Post('webhooks/payments')
  @HttpCode(200)
  async webhook(@Req() req: Request & { rawBody?: Buffer }, @Headers() headers: Record<string, string>) {
    const event = await this.provider.parseWebhook(req.rawBody ?? Buffer.from(JSON.stringify(req.body)), headers);
    const seen = await this.prisma.webhookEvent.findUnique({ where: { id: event.id } });
    if (seen?.processedAt) return { ok: true, duplicate: true };
    await this.prisma.webhookEvent.upsert({
      where: { id: event.id },
      create: { id: event.id, provider: this.provider.name, type: event.type, payload: event as object },
      update: {},
    });

    switch (event.type) {
      case 'payee.updated': {
        const user = await this.prisma.user.findFirst({ where: { payPayeeId: event.payeeId } });
        if (user) await this.payments.refreshPayee(user.id);
        break;
      }
      case 'payout.paid':
        await this.prisma.payout.updateMany({ where: { providerRef: event.payoutRef }, data: { status: 'PAID', paidAt: new Date() } });
        break;
      case 'payout.failed': {
        const p = await this.prisma.payout.findFirst({ where: { providerRef: event.payoutRef } });
        if (p) await this.wallet.reversePayout(p.id, event.failureReason ?? 'The bank rejected the payment');
        break;
      }
      case 'payment.failed':
        await this.prisma.payment.updateMany({ where: { providerRef: event.paymentRef }, data: { status: 'FAILED' } });
        break;
      default:
        this.log.debug(`Ignored ${event.type}`);
    }
    await this.prisma.webhookEvent.update({ where: { id: event.id }, data: { processedAt: new Date() } });
    return { ok: true };
  }
}
