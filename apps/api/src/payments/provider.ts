/**
 * Everything Charger needs from a payment gateway. DPayments is plugged in by
 * implementing this interface in dpayments.provider.ts — nothing else in the app changes.
 * All amounts are integer pence, GBP.
 */
export interface PaymentProvider {
  readonly name: string;

  /** Create (or return) the gateway's customer record for a driver. */
  createCustomer(input: { userId: string; email: string; name: string }): Promise<{ customerId: string }>;

  /**
   * Start saving a card (with 3-D Secure / SCA). Returns what the app needs to show the
   * gateway's card form: a hosted URL or a client secret for its SDK.
   */
  createCardSetup(customerId: string): Promise<{ setupId: string; clientSecret?: string; hostedUrl?: string }>;

  listCards(customerId: string): Promise<Array<{ id: string; brand: string; last4: string; expMonth: number; expYear: number; isDefault: boolean }>>;

  /** Hold money on the driver's saved card. Nothing is charged until capture. */
  authorize(input: { customerId: string; amountPence: number; reference: string; description: string }): Promise<{ paymentRef: string; status: 'AUTHORISED' | 'REQUIRES_ACTION' | 'FAILED'; actionUrl?: string; failureReason?: string }>;

  /** Take some or all of a hold. Anything not captured is released. */
  capture(paymentRef: string, amountPence: number): Promise<{ capturedPence: number }>;

  /** Charge the saved card without the driver present (e.g. when the final amount is above the hold). */
  chargeOffSession(input: { customerId: string; amountPence: number; reference: string; description: string }): Promise<{ paymentRef: string; status: 'CAPTURED' | 'FAILED'; failureReason?: string }>;

  /** Release a hold without charging. */
  void(paymentRef: string): Promise<void>;

  refund(paymentRef: string, amountPence: number, reason: string): Promise<{ refundRef: string }>;

  /** Create the host's payee account and start identity checks (KYC). */
  createPayee(input: { userId: string; email: string; firstName: string; lastName: string; phone?: string | null }): Promise<{ payeeId: string; onboardingUrl?: string }>;

  getPayeeStatus(payeeId: string): Promise<{ kyc: 'PENDING' | 'VERIFIED' | 'REJECTED'; payoutsEnabled: boolean; requirements: string[] }>;

  /** Send money to the host's bank account (Faster Payments). */
  payout(input: { payeeId: string; amountPence: number; reference: string }): Promise<{ payoutRef: string; status: 'PROCESSING' | 'PAID' | 'FAILED' }>;

  /** Check a webhook's signature and turn it into a standard event. */
  parseWebhook(rawBody: Buffer, headers: Record<string, string | string[] | undefined>): Promise<PaymentWebhookEvent>;
}

export type PaymentWebhookEvent =
  | { id: string; type: 'payment.authorised' | 'payment.captured' | 'payment.failed' | 'payment.refunded'; paymentRef: string; amountPence?: number }
  | { id: string; type: 'payee.updated'; payeeId: string }
  | { id: string; type: 'payout.paid' | 'payout.failed'; payoutRef: string; failureReason?: string }
  | { id: string; type: 'card.saved'; customerId: string }
  | { id: string; type: 'unknown'; raw: unknown };

export const PAYMENT_PROVIDER = Symbol('PAYMENT_PROVIDER');
