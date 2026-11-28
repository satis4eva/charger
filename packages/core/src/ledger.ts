import type { FeeSplit } from './fees.ts';

/**
 * Double-entry ledger. Every money movement is a set of lines that sums to zero,
 * so any wallet balance can be rebuilt from its history.
 * Positive = money owed TO that account.
 */
export type LedgerAccount =
  | 'DRIVER_CARD' // money in from the driver's card (via the payment provider)
  | 'HOST_PENDING' // host earnings waiting for the 24h settlement window
  | 'HOST_AVAILABLE' // host earnings that can be withdrawn
  | 'HOST_PAYOUT' // money sent to the host's bank
  | 'PLATFORM_REVENUE' // DBS Group fees, excluding VAT
  | 'VAT_PAYABLE' // VAT on fees, owed to HMRC
  | 'REFUNDS';

export interface LedgerLine {
  account: LedgerAccount;
  amountPence: number;
  /** User the line belongs to, for wallet accounts. */
  userId?: string;
}

export function assertBalanced(lines: LedgerLine[]): void {
  const sum = lines.reduce((acc, l) => acc + l.amountPence, 0);
  if (sum !== 0) throw new Error(`Ledger entry does not balance (off by ${sum}p)`);
}

/** Lines written when a session's payment is captured. */
export function captureLines(split: FeeSplit, hostId: string): LedgerLine[] {
  const lines: LedgerLine[] = [
    { account: 'DRIVER_CARD', amountPence: -split.driverTotalPence },
    { account: 'HOST_PENDING', amountPence: split.hostNetPence, userId: hostId },
    { account: 'PLATFORM_REVENUE', amountPence: split.platformNetPence },
    { account: 'VAT_PAYABLE', amountPence: split.vatPence },
  ];
  assertBalanced(lines);
  return lines;
}

/** Lines written when the 24h window passes with no dispute. */
export function settleLines(hostNetPence: number, hostId: string): LedgerLine[] {
  return [
    { account: 'HOST_PENDING', amountPence: -hostNetPence, userId: hostId },
    { account: 'HOST_AVAILABLE', amountPence: hostNetPence, userId: hostId },
  ];
}

/** Lines written when a host withdraws to their bank. */
export function payoutLines(amountPence: number, hostId: string): LedgerLine[] {
  return [
    { account: 'HOST_AVAILABLE', amountPence: -amountPence, userId: hostId },
    { account: 'HOST_PAYOUT', amountPence: amountPence, userId: hostId },
  ];
}

/**
 * Lines for a refund to the driver. The refund comes out of the host's pending earnings
 * first, then platform revenue, in proportion to how the original payment was split.
 */
export function refundLines(split: FeeSplit, refundPence: number, hostId: string): LedgerLine[] {
  if (refundPence <= 0 || refundPence > split.driverTotalPence) {
    throw new RangeError('Refund must be more than 0 and no more than the amount paid');
  }
  const share = refundPence / split.driverTotalPence;
  const fromHost = Math.round(split.hostNetPence * share);
  const fromVat = Math.round(split.vatPence * share);
  const fromPlatform = refundPence - fromHost - fromVat;
  const lines: LedgerLine[] = [
    { account: 'REFUNDS', amountPence: refundPence },
    { account: 'HOST_PENDING', amountPence: -fromHost, userId: hostId },
    { account: 'VAT_PAYABLE', amountPence: -fromVat },
    { account: 'PLATFORM_REVENUE', amountPence: -fromPlatform },
  ];
  assertBalanced(lines);
  return lines;
}

export function balance(lines: LedgerLine[], account: LedgerAccount, userId?: string): number {
  return lines
    .filter((l) => l.account === account && (userId === undefined || l.userId === userId))
    .reduce((acc, l) => acc + l.amountPence, 0);
}

export const MIN_WITHDRAWAL_PENCE = 500;
