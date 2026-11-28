// Shared domain types. Plain unions (no enums) so the code runs unchanged in Node, Next.js and React Native.

export const CONNECTORS = ['TYPE2_SOCKET', 'TYPE2_TETHERED', 'CCS', 'CHADEMO', 'TYPE1'] as const;
export type Connector = (typeof CONNECTORS)[number];

export const BOOKING_MODES = ['NEIGHBOUR', 'DESTINATION', 'INSTANT'] as const;
export type BookingMode = (typeof BOOKING_MODES)[number];

export const PRICING_TYPES = ['KWH', 'HOUR', 'FLAT'] as const;
export type PricingType = (typeof PRICING_TYPES)[number];

export const BOOKING_STATUSES = [
  'REQUESTED',
  'CONFIRMED',
  'DECLINED',
  'EXPIRED',
  'CANCELLED',
  'CHECKED_IN',
  'CHARGING',
  'COMPLETED',
  'DISPUTED',
  'SETTLED',
] as const;
export type BookingStatus = (typeof BOOKING_STATUSES)[number];

export type Role = 'DRIVER' | 'HOST' | 'SUPPORT' | 'ADMIN';

/** Times of day are "HH:MM" in Europe/London local time. */
export type TimeOfDay = string;

export interface PeakWindow {
  start: TimeOfDay;
  end: TimeOfDay;
  pricePence: number;
}

export interface PricingRule {
  type: PricingType;
  /** Price per kWh, per hour, or per session (FLAT), in pence. */
  pricePence: number;
  /** Minimum the driver pays for a completed session, in pence. */
  minFeePence: number;
  /** Charged per hour the car stays past the booked end, after the grace period. */
  idleFeePencePerHour: number;
  idleGraceMinutes: number;
  /** Optional higher (or lower) price inside a daily window, KWH and HOUR only. */
  peak?: PeakWindow;
}

export interface WeeklyRule {
  /** 0 = Sunday … 6 = Saturday */
  dayOfWeek: number;
  start: TimeOfDay;
  end: TimeOfDay;
}
