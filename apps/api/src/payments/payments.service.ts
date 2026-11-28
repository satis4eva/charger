import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';
import { PAYMENT_PROVIDER, type PaymentProvider } from './provider';

/** Card and payee set-up for users. Booking payments live in BookingsService / SessionsService. */
@Injectable()
export class PaymentsService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(PAYMENT_PROVIDER) readonly provider: PaymentProvider,
  ) {}

  async ensureCustomer(userId: string): Promise<string> {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    if (user.payCustomerId) return user.payCustomerId;
    const { customerId } = await this.provider.createCustomer({ userId, email: user.email, name: `${user.firstName} ${user.lastName}` });
    await this.prisma.user.update({ where: { id: userId }, data: { payCustomerId: customerId } });
    return customerId;
  }

  async startCardSetup(userId: string) {
    const customerId = await this.ensureCustomer(userId);
    return this.provider.createCardSetup(customerId);
  }

  async cards(userId: string) {
    const customerId = await this.ensureCustomer(userId);
    return this.provider.listCards(customerId);
  }

  async requireCard(userId: string): Promise<string> {
    const customerId = await this.ensureCustomer(userId);
    const cards = await this.provider.listCards(customerId);
    if (!cards.length) throw new BadRequestException({ message: 'Add a payment card before booking.', code: 'NO_CARD' });
    return customerId;
  }

  /** Host payout onboarding: creates the payee and returns the ID-check link if the gateway uses one. */
  async startPayeeOnboarding(userId: string) {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    let payeeId = user.payPayeeId;
    let onboardingUrl: string | undefined;
    if (!payeeId) {
      const r = await this.provider.createPayee({ userId, email: user.email, firstName: user.firstName, lastName: user.lastName, phone: user.phone });
      payeeId = r.payeeId;
      onboardingUrl = r.onboardingUrl;
      await this.prisma.user.update({ where: { id: userId }, data: { payPayeeId: payeeId, kycStatus: 'PENDING' } });
    }
    const status = await this.refreshPayee(userId);
    return { payeeId, onboardingUrl, ...status };
  }

  async refreshPayee(userId: string) {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    if (!user.payPayeeId) return { kyc: 'NOT_STARTED' as const, payoutsEnabled: false, requirements: ['Start payout set-up'] };
    const s = await this.provider.getPayeeStatus(user.payPayeeId);
    await this.prisma.user.update({ where: { id: userId }, data: { kycStatus: s.kyc, payoutsEnabled: s.payoutsEnabled } });
    return s;
  }
}
