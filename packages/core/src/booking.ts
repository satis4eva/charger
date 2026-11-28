import type { BookingStatus } from './types.ts';

export type BookingEvent =
  | 'APPROVE'
  | 'DECLINE'
  | 'EXPIRE'
  | 'CANCEL'
  | 'CHECK_IN'
  | 'START'
  | 'END'
  | 'RAISE_DISPUTE'
  | 'SETTLE'
  | 'RESOLVE';

/** The booking lifecycle drawn in the spec. Anything not listed is not allowed. */
const TRANSITIONS: Record<BookingStatus, Partial<Record<BookingEvent, BookingStatus>>> = {
  REQUESTED: { APPROVE: 'CONFIRMED', DECLINE: 'DECLINED', EXPIRE: 'EXPIRED', CANCEL: 'CANCELLED' },
  CONFIRMED: { CHECK_IN: 'CHECKED_IN', CANCEL: 'CANCELLED', EXPIRE: 'EXPIRED' },
  CHECKED_IN: { START: 'CHARGING', CANCEL: 'CANCELLED' },
  CHARGING: { END: 'COMPLETED' },
  COMPLETED: { RAISE_DISPUTE: 'DISPUTED', SETTLE: 'SETTLED' },
  DISPUTED: { RESOLVE: 'SETTLED' },
  DECLINED: {},
  EXPIRED: {},
  CANCELLED: {},
  SETTLED: {},
};

export class BookingTransitionError extends Error {
  readonly from: BookingStatus;
  readonly event: BookingEvent;
  constructor(from: BookingStatus, event: BookingEvent) {
    super(`Cannot ${event.toLowerCase().replace('_', ' ')} a booking that is ${from.toLowerCase()}`);
    this.from = from;
    this.event = event;
  }
}

export function nextStatus(from: BookingStatus, event: BookingEvent): BookingStatus {
  const to = TRANSITIONS[from][event];
  if (!to) throw new BookingTransitionError(from, event);
  return to;
}

export function canTransition(from: BookingStatus, event: BookingEvent): boolean {
  return Boolean(TRANSITIONS[from][event]);
}

export const ACTIVE_STATUSES: BookingStatus[] = ['REQUESTED', 'CONFIRMED', 'CHECKED_IN', 'CHARGING'];

export interface CancellationPolicy {
  /** Free cancellation up to this many hours before the start. */
  freeUntilHours: number;
  /** Share of the estimate charged for a late cancellation by the driver, in bps. */
  lateFeeBps: number;
}

export const DEFAULT_CANCELLATION: CancellationPolicy = { freeUntilHours: 2, lateFeeBps: 5000 };

/**
 * Fee charged when a booking is cancelled. Hosts cancelling never charge the driver
 * (they get a ranking penalty instead, handled by the API).
 */
export function cancellationFee(
  by: 'DRIVER' | 'HOST',
  estimatePence: number,
  bookedStart: Date,
  now: Date,
  policy: CancellationPolicy = DEFAULT_CANCELLATION,
): number {
  if (by === 'HOST') return 0;
  const hoursBefore = (bookedStart.getTime() - now.getTime()) / 3_600_000;
  if (hoursBefore >= policy.freeUntilHours) return 0;
  return Math.round((estimatePence * policy.lateFeeBps) / 10000);
}

/** How long a host has to answer a request: shorter for bookings that start soon. */
export function approvalDeadline(requestedAt: Date, bookedStart: Date): Date {
  const untilStart = bookedStart.getTime() - requestedAt.getTime();
  const twoHours = 2 * 3_600_000;
  const windowMs = Math.min(twoHours, Math.max(5 * 60_000, untilStart / 2));
  return new Date(requestedAt.getTime() + windowMs);
}

/** Payment settles automatically this long after a session ends, unless someone raises a query. */
export const AUTO_SETTLE_HOURS = 24;
