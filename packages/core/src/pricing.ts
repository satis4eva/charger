import { assertPence } from './money.ts';
import { inWindow, londonClock, minutesBetween } from './time.ts';
import type { PricingRule } from './types.ts';

export interface SessionFacts {
  bookedStart: Date;
  bookedEnd: Date;
  /** When the driver started the session (plugged in). */
  startedAt: Date;
  /** When the session was ended (unplugged / end photo). */
  endedAt: Date;
  /** Energy delivered. From the charger API, or estimated from battery % photos. */
  kwh: number;
}

export interface ChargeBreakdown {
  energyOrTimePence: number;
  idlePence: number;
  /** Extra added so the total meets the host's minimum fee. */
  minimumTopUpPence: number;
  totalPence: number;
  unitPricePence: number;
  billedUnits: number;
  idleMinutes: number;
}

/** Unit price in force at a given moment (peak window or standard). */
export function unitPriceAt(rule: PricingRule, at: Date): number {
  if (rule.peak && rule.type !== 'FLAT') {
    const { minutes } = londonClock(at);
    if (inWindow(minutes, rule.peak.start, rule.peak.end)) return rule.peak.pricePence;
  }
  return rule.pricePence;
}

/**
 * Work out what the driver owes the host for a completed session, before platform fees.
 *
 * - KWH: energy delivered × price. The default, and the fairest for both sides.
 * - HOUR: the driver reserved the space, so the booked slot is billed in full
 *   (an early finish does not cut the host's pay — the problem seen in the Co Charger test).
 *   If the driver stays longer, the extra time is billed at the same rate.
 * - FLAT: one price per session.
 * Then: idle fee for overstaying past the booked end (after the grace period), and the minimum fee.
 */
export function priceSession(rule: PricingRule, s: SessionFacts): ChargeBreakdown {
  assertPence(rule.pricePence, 'pricePence');
  assertPence(rule.minFeePence, 'minFeePence');
  if (!(s.kwh >= 0)) throw new RangeError('kwh must be zero or more');
  if (s.endedAt < s.startedAt) throw new RangeError('Session cannot end before it starts');

  const unitPricePence = unitPriceAt(rule, s.startedAt);
  let billedUnits: number;
  let energyOrTimePence: number;

  switch (rule.type) {
    case 'KWH':
      billedUnits = Math.round(s.kwh * 100) / 100;
      energyOrTimePence = Math.round(billedUnits * unitPricePence);
      break;
    case 'HOUR': {
      const bookedMinutes = Math.max(0, minutesBetween(s.bookedStart, s.bookedEnd));
      const usedMinutes = Math.max(0, minutesBetween(s.startedAt, s.endedAt));
      const minutes = Math.max(bookedMinutes, Math.min(usedMinutes, bookedMinutes + rule.idleGraceMinutes));
      billedUnits = Math.round((minutes / 60) * 100) / 100;
      energyOrTimePence = Math.round((minutes / 60) * unitPricePence);
      break;
    }
    case 'FLAT':
      billedUnits = 1;
      energyOrTimePence = unitPricePence;
      break;
  }

  const overstay = minutesBetween(s.bookedEnd, s.endedAt) - rule.idleGraceMinutes;
  const idleMinutes = Math.max(0, Math.ceil(overstay));
  const idlePence = Math.round((idleMinutes / 60) * rule.idleFeePencePerHour);

  const subtotal = energyOrTimePence + idlePence;
  const minimumTopUpPence = Math.max(0, rule.minFeePence - subtotal);
  return {
    energyOrTimePence,
    idlePence,
    minimumTopUpPence,
    totalPence: subtotal + minimumTopUpPence,
    unitPricePence,
    billedUnits,
    idleMinutes,
  };
}

export interface EstimateInput {
  rule: PricingRule;
  start: Date;
  end: Date;
  chargerPowerKw: number;
  /** Car's maximum AC charging rate; the slower of car and charger wins. */
  vehicleMaxAcKw?: number;
  batteryKwh?: number;
  /** Current battery %, if the driver gives it. */
  startPercent?: number;
}

/** Estimate shown before booking and held (pre-authorised) on the driver's card. */
export function estimateSession(input: EstimateInput): { kwh: number; chargePence: number } {
  const hours = Math.max(0, minutesBetween(input.start, input.end)) / 60;
  const rate = Math.min(input.chargerPowerKw, input.vehicleMaxAcKw ?? input.chargerPowerKw) * 0.9; // ~90% efficiency
  let kwh = rate * hours;
  if (input.batteryKwh) {
    const room = input.batteryKwh * (1 - (input.startPercent ?? 20) / 100);
    kwh = Math.min(kwh, Math.max(0, room));
  }
  kwh = Math.round(kwh * 10) / 10;
  const priced = priceSession(input.rule, {
    bookedStart: input.start,
    bookedEnd: input.end,
    startedAt: input.start,
    endedAt: input.end,
    kwh,
  });
  return { kwh, chargePence: priced.totalPence };
}

/** kWh from battery % before and after (used with dashboard photos). */
export function kwhFromPercent(batteryKwh: number, startPercent: number, endPercent: number): number {
  if (endPercent < startPercent) return 0;
  return Math.round(((endPercent - startPercent) / 100) * batteryKwh * 100) / 100;
}
