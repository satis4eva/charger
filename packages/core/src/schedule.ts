import { londonClock, parseTimeOfDay } from './time.ts';
import type { WeeklyRule } from './types.ts';

export interface Slot {
  start: Date;
  end: Date;
}

export function overlaps(a: Slot, b: Slot): boolean {
  return a.start < b.end && b.start < a.end;
}

/**
 * True when the whole slot sits inside the host's weekly availability.
 * Slots are checked in 15-minute steps so a booking can span two adjacent rules
 * (e.g. Mon 18:00–24:00 and Tue 00:00–07:00 for an overnight charge).
 */
export function fitsWeeklyRules(slot: Slot, rules: WeeklyRule[]): boolean {
  if (slot.end <= slot.start) return false;
  const step = 15 * 60_000;
  for (let t = slot.start.getTime(); t < slot.end.getTime(); t += step) {
    const { minutes, dayOfWeek } = londonClock(new Date(t));
    const covered = rules.some(
      (r) => r.dayOfWeek === dayOfWeek && minutes >= parseTimeOfDay(r.start) && minutes < parseTimeOfDay(r.end),
    );
    if (!covered) return false;
  }
  return true;
}

export interface SlotCheck {
  ok: boolean;
  reason?: 'OUTSIDE_AVAILABILITY' | 'CLASHES_WITH_BOOKING' | 'BLACKOUT' | 'TOO_SHORT' | 'TOO_LONG' | 'IN_THE_PAST';
}

export function checkSlot(
  slot: Slot,
  opts: {
    rules: WeeklyRule[];
    existing: Slot[];
    blackouts?: Slot[];
    minMinutes?: number;
    maxMinutes?: number;
    now?: Date;
    /** Gap kept free between bookings so the next driver can park. */
    bufferMinutes?: number;
  },
): SlotCheck {
  const minutes = (slot.end.getTime() - slot.start.getTime()) / 60_000;
  if (opts.now && slot.start < opts.now) return { ok: false, reason: 'IN_THE_PAST' };
  if (opts.minMinutes && minutes < opts.minMinutes) return { ok: false, reason: 'TOO_SHORT' };
  if (opts.maxMinutes && minutes > opts.maxMinutes) return { ok: false, reason: 'TOO_LONG' };
  if (!fitsWeeklyRules(slot, opts.rules)) return { ok: false, reason: 'OUTSIDE_AVAILABILITY' };
  if (opts.blackouts?.some((b) => overlaps(slot, b))) return { ok: false, reason: 'BLACKOUT' };
  const buffer = (opts.bufferMinutes ?? 0) * 60_000;
  const padded = { start: new Date(slot.start.getTime() - buffer), end: new Date(slot.end.getTime() + buffer) };
  if (opts.existing.some((e) => overlaps(padded, e))) return { ok: false, reason: 'CLASHES_WITH_BOOKING' };
  return { ok: true };
}

/**
 * Expand a recurring neighbour booking (e.g. every Tue and Fri, 19:00 for 10 hours)
 * into concrete slots for the next N weeks. Times are UK local.
 */
export function expandRecurrence(opts: {
  from: Date;
  daysOfWeek: number[];
  startTime: string;
  durationMinutes: number;
  weeks: number;
}): Slot[] {
  const slots: Slot[] = [];
  const startMin = parseTimeOfDay(opts.startTime);
  for (let d = 0; d < opts.weeks * 7; d++) {
    const dayUtc = new Date(Date.UTC(opts.from.getUTCFullYear(), opts.from.getUTCMonth(), opts.from.getUTCDate() + d, 12));
    const { dayOfWeek } = londonClock(dayUtc);
    if (!opts.daysOfWeek.includes(dayOfWeek)) continue;
    const start = londonLocalToUtc(dayUtc, startMin);
    if (start < opts.from) continue;
    slots.push({ start, end: new Date(start.getTime() + opts.durationMinutes * 60_000) });
  }
  return slots;
}

/** Convert a UK local minute-of-day on the given calendar day to a UTC Date (handles BST). */
export function londonLocalToUtc(day: Date, minuteOfDay: number): Date {
  const guess = new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate(), 0, minuteOfDay));
  const offset = londonClock(guess).minutes - (minuteOfDay % 1440);
  // offset is 0 in winter (GMT) or 60 in summer (BST); wrap for times near midnight
  const normalised = ((offset % 1440) + 1440) % 1440;
  const shift = normalised > 720 ? normalised - 1440 : normalised;
  return new Date(guess.getTime() - shift * 60_000);
}
