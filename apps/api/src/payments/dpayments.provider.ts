import { createHmac, timingSafeEqual } from 'node:crypto';
import type { PaymentProvider, PaymentWebhookEvent } from './provider';

/**
 * DPayments adapter — FILL IN when the gateway is ready.
 *
 * The endpoint paths and field names below are placeholders that show the shape of
 * each call. Replace them with DPayments' real API (see the checklist in docs/PAYMENTS.md).
 * The rest of the app only talks to the PaymentProvider interface, so nothing else changes.
 */
export class DPaymentsProvider implements PaymentProvider {
  readonly name = 'dpayments';

  constructor(
    private readonly baseUrl: string,
    private readonly apiKey: string,
    private readonly webhookSecret: string,
  ) {
    if (!baseUrl || !apiKey) throw new Error('DPAYMENTS_API_URL and DPAYMENTS_API_KEY must be set when PAYMENT_PROVIDER=dpayments');
  }

  private async call<T>(method: 'GET' | 'POST', path: string, body?: unknown, idempotencyKey?: string): Promise<T> {
    const res = await fetch(`${this.baseUrl}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json',
        ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(`DPayments ${method} ${path} failed (${res.status}): ${JSON.stringify(data)}`);
    return data as T;
  }

  async createCustomer(input: { userId: string; email: string; name: string }) {
    const r = await this.call<{ id: string }>('POST', '/v1/customers', { external_id: input.userId, email: input.email, name: input.name }, `cus-${input.userId}`);
    return { customerId: r.id };
  }

  async createCardSetup(customerId: string) {
    const r = await this.call<{ id: string; client_secret?: string; hosted_url?: string }>('POST', '/v1/card-setups', { customer: customerId, sca: true });
    return { setupId: r.id, clientSecret: r.client_secret, hostedUrl: r.hosted_url };
  }

  async listCards(customerId: string) {
    const r = await this.call<{ data: Array<{ id: string; brand: string; last4: string; exp_month: number; exp_year: number; default: boolean }> }>('GET', `/v1/customers/${customerId}/cards`);
    return r.data.map((c) => ({ id: c.id, brand: c.brand, last4: c.last4, expMonth: c.exp_month, expYear: c.exp_year, isDefault: c.default }));
  }

  async authorize(input: { customerId: string; amountPence: number; reference: string; description: string }) {
    const r = await this.call<{ id: string; status: string; action_url?: string; failure_reason?: string }>(
      'POST',
      '/v1/payments',
      { customer: input.customerId, amount: input.amountPence, currency: 'GBP', capture: 'manual', reference: input.reference, description: input.description },
      `auth-${input.reference}`,
    );
    const status = r.status === 'authorised' ? 'AUTHORISED' : r.status === 'requires_action' ? 'REQUIRES_ACTION' : 'FAILED';
    return { paymentRef: r.id, status: status as 'AUTHORISED' | 'REQUIRES_ACTION' | 'FAILED', actionUrl: r.action_url, failureReason: r.failure_reason };
  }

  async capture(paymentRef: string, amountPence: number) {
    const r = await this.call<{ captured_amount: number }>('POST', `/v1/payments/${paymentRef}/capture`, { amount: amountPence }, `cap-${paymentRef}`);
    return { capturedPence: r.captured_amount };
  }

  async chargeOffSession(input: { customerId: string; amountPence: number; reference: string; description: string }) {
    const r = await this.call<{ id: string; status: string; failure_reason?: string }>(
      'POST',
      '/v1/payments',
      { customer: input.customerId, amount: input.amountPence, currency: 'GBP', capture: 'automatic', off_session: true, reference: input.reference, description: input.description },
      `off-${input.reference}`,
    );
    return { paymentRef: r.id, status: (r.status === 'captured' ? 'CAPTURED' : 'FAILED') as 'CAPTURED' | 'FAILED', failureReason: r.failure_reason };
  }

  async void(paymentRef: string) {
    await this.call('POST', `/v1/payments/${paymentRef}/cancel`, {}, `void-${paymentRef}`);
  }

  async refund(paymentRef: string, amountPence: number, reason: string) {
    const r = await this.call<{ id: string }>('POST', '/v1/refunds', { payment: paymentRef, amount: amountPence, reason });
    return { refundRef: r.id };
  }

  async createPayee(input: { userId: string; email: string; firstName: string; lastName: string; phone?: string | null }) {
    const r = await this.call<{ id: string; onboarding_url?: string }>(
      'POST',
      '/v1/payees',
      { external_id: input.userId, email: input.email, first_name: input.firstName, last_name: input.lastName, phone: input.phone, country: 'GB' },
      `payee-${input.userId}`,
    );
    return { payeeId: r.id, onboardingUrl: r.onboarding_url };
  }

  async getPayeeStatus(payeeId: string) {
    const r = await this.call<{ kyc_status: string; payouts_enabled: boolean; requirements?: string[] }>('GET', `/v1/payees/${payeeId}`);
    const kyc = r.kyc_status === 'verified' ? 'VERIFIED' : r.kyc_status === 'rejected' ? 'REJECTED' : 'PENDING';
    return { kyc: kyc as 'PENDING' | 'VERIFIED' | 'REJECTED', payoutsEnabled: r.payouts_enabled, requirements: r.requirements ?? [] };
  }

  async payout(input: { payeeId: string; amountPence: number; reference: string }) {
    const r = await this.call<{ id: string; status: string }>('POST', '/v1/payouts', { payee: input.payeeId, amount: input.amountPence, currency: 'GBP', reference: input.reference }, `po-${input.reference}`);
    const status = r.status === 'paid' ? 'PAID' : r.status === 'failed' ? 'FAILED' : 'PROCESSING';
    return { payoutRef: r.id, status: status as 'PROCESSING' | 'PAID' | 'FAILED' };
  }

  async parseWebhook(rawBody: Buffer, headers: Record<string, string | string[] | undefined>): Promise<PaymentWebhookEvent> {
    const signature = String(headers['x-dpayments-signature'] ?? '');
    const expected = createHmac('sha256', this.webhookSecret).update(rawBody).digest('hex');
    if (!signature || signature.length !== expected.length || !timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) {
      throw new Error('Invalid DPayments webhook signature');
    }
    const e = JSON.parse(rawBody.toString('utf8')) as { id: string; type: string; data: any };
    switch (e.type) {
      case 'payment.authorised':
      case 'payment.captured':
      case 'payment.failed':
      case 'payment.refunded':
        return { id: e.id, type: e.type, paymentRef: e.data.id, amountPence: e.data.amount };
      case 'payee.updated':
        return { id: e.id, type: 'payee.updated', payeeId: e.data.id };
      case 'payout.paid':
      case 'payout.failed':
        return { id: e.id, type: e.type, payoutRef: e.data.id, failureReason: e.data.failure_reason };
      case 'card.saved':
        return { id: e.id, type: 'card.saved', customerId: e.data.customer };
      default:
        return { id: e.id, type: 'unknown', raw: e };
    }
  }
}
