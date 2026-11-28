import { Logger } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { PaymentProvider, PaymentWebhookEvent } from './provider';

/**
 * Payment provider for building and testing before DPayments is connected.
 * Every call succeeds (except holds over £500, to test failures), cards are fake,
 * KYC passes straight away and payouts are "paid" at once.
 * Set PAYMENT_PROVIDER=dpayments to switch.
 */
export class MockPaymentProvider implements PaymentProvider {
  readonly name = 'mock';
  private readonly log = new Logger('MockPayments');

  async createCustomer(input: { userId: string }) {
    return { customerId: `mock_cus_${input.userId}` };
  }

  async createCardSetup(customerId: string) {
    return { setupId: `mock_setup_${randomUUID()}`, hostedUrl: `about:blank#mock-card-saved-for-${customerId}` };
  }

  async listCards() {
    return [{ id: 'mock_card_visa', brand: 'visa', last4: '4242', expMonth: 12, expYear: 2030, isDefault: true }];
  }

  async authorize(input: { amountPence: number; reference: string }) {
    this.log.log(`hold ${input.amountPence}p for ${input.reference}`);
    if (input.amountPence > 50_000) {
      return { paymentRef: `mock_pay_${randomUUID()}`, status: 'FAILED' as const, failureReason: 'Mock: holds over £500 are declined' };
    }
    return { paymentRef: `mock_pay_${randomUUID()}`, status: 'AUTHORISED' as const };
  }

  async capture(paymentRef: string, amountPence: number) {
    this.log.log(`capture ${amountPence}p on ${paymentRef}`);
    return { capturedPence: amountPence };
  }

  async chargeOffSession(input: { amountPence: number; reference: string }) {
    this.log.log(`off-session charge ${input.amountPence}p for ${input.reference}`);
    return { paymentRef: `mock_pay_${randomUUID()}`, status: 'CAPTURED' as const };
  }

  async void(paymentRef: string) {
    this.log.log(`void ${paymentRef}`);
  }

  async refund(paymentRef: string, amountPence: number) {
    this.log.log(`refund ${amountPence}p on ${paymentRef}`);
    return { refundRef: `mock_ref_${randomUUID()}` };
  }

  async createPayee(input: { userId: string }) {
    return { payeeId: `mock_payee_${input.userId}` };
  }

  async getPayeeStatus() {
    return { kyc: 'VERIFIED' as const, payoutsEnabled: true, requirements: [] };
  }

  async payout(input: { amountPence: number; payeeId: string }) {
    this.log.log(`payout ${input.amountPence}p to ${input.payeeId}`);
    return { payoutRef: `mock_po_${randomUUID()}`, status: 'PAID' as const };
  }

  async parseWebhook(rawBody: Buffer): Promise<PaymentWebhookEvent> {
    return JSON.parse(rawBody.toString('utf8')) as PaymentWebhookEvent;
  }
}
