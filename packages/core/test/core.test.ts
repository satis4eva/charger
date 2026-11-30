import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  splitPayment,
  priceSession,
  estimateSession,
  kwhFromPercent,
  nextStatus,
  canTransition,
  BookingTransitionError,
  cancellationFee,
  approvalDeadline,
  captureLines,
  settleLines,
  payoutLines,
  refundLines,
  assertBalanced,
  balance,
  checkSlot,
  expandRecurrence,
  londonLocalToUtc,
  londonClock,
  inWindow,
  distanceMetres,
  canCheckIn,
  fuzzLocation,
  formatGBP,
  type PricingRule,
  type WeeklyRule,
} from '../src/index.ts';

const d = (iso: string) => new Date(iso);

test('fee split with default fees: 3% host commission, flat 50p driver fee (35 kWh at 36p)', () => {
  const s = splitPayment(1260);
  assert.equal(s.driverFeeNetPence, 50);
  assert.equal(s.driverFeeVatPence, 10);
  assert.equal(s.driverTotalPence, 1320);
  assert.equal(s.hostCommissionNetPence, 38);
  assert.equal(s.hostCommissionVatPence, 8);
  assert.equal(s.hostNetPence, 1214);
  assert.equal(s.platformNetPence, 88);
  assert.equal(s.vatPence, 18);
  // every penny accounted for
  assert.equal(s.driverTotalPence, s.hostNetPence + s.platformNetPence + s.vatPence);
});

test('flat driver fee is the same for a small session', () => {
  const s = splitPayment(200);
  assert.equal(s.driverFeeNetPence, 50);
  assert.equal(s.driverTotalPence, 200 + 50 + 10);
});

test('percentage driver fee with a minimum still works when configured', () => {
  const fees = { hostCommissionBps: 1000, driverServiceBps: 500, driverServiceMinPence: 30, vatBps: 2000 };
  const big = splitPayment(1260, fees);
  assert.equal(big.driverFeeNetPence, 63);
  assert.equal(big.hostNetPence, 1109);
  assert.equal(splitPayment(200, fees).driverFeeNetPence, 30);
});

test('zero charge means zero fees', () => {
  assert.equal(splitPayment(0).driverTotalPence, 0);
  assert.throws(() => splitPayment(-1));
  assert.throws(() => splitPayment(1.5));
});

const kwhRule: PricingRule = { type: 'KWH', pricePence: 36, minFeePence: 100, idleFeePencePerHour: 300, idleGraceMinutes: 15 };

test('per-kWh pricing bills energy delivered', () => {
  const r = priceSession(kwhRule, {
    bookedStart: d('2026-12-01T19:00:00Z'),
    bookedEnd: d('2026-12-02T07:00:00Z'),
    startedAt: d('2026-12-01T19:02:00Z'),
    endedAt: d('2026-12-02T06:50:00Z'),
    kwh: 35,
  });
  assert.equal(r.totalPence, 1260);
  assert.equal(r.idlePence, 0);
});

test('minimum fee tops up a tiny session', () => {
  const r = priceSession(kwhRule, {
    bookedStart: d('2026-12-01T11:45:00Z'),
    bookedEnd: d('2026-12-01T12:45:00Z'),
    startedAt: d('2026-12-01T11:44:00Z'),
    endedAt: d('2026-12-01T11:54:30Z'),
    kwh: 1.2,
  });
  assert.equal(r.energyOrTimePence, 43);
  assert.equal(r.minimumTopUpPence, 57);
  assert.equal(r.totalPence, 100);
});

test('hourly pricing bills the whole booked slot even if the driver leaves early (Co Charger test case)', () => {
  const hourly: PricingRule = { type: 'HOUR', pricePence: 115, minFeePence: 100, idleFeePencePerHour: 0, idleGraceMinutes: 15 };
  const r = priceSession(hourly, {
    bookedStart: d('2023-12-05T11:45:00Z'),
    bookedEnd: d('2023-12-05T12:45:00Z'),
    startedAt: d('2023-12-05T11:44:00Z'),
    endedAt: d('2023-12-05T11:54:30Z'),
    kwh: 0,
  });
  assert.equal(r.totalPence, 115); // Co Charger paid on 10.5 minutes → £1.00 minimum
});

test('overstay beyond grace adds an idle fee', () => {
  const r = priceSession(kwhRule, {
    bookedStart: d('2026-12-01T19:00:00Z'),
    bookedEnd: d('2026-12-01T21:00:00Z'),
    startedAt: d('2026-12-01T19:00:00Z'),
    endedAt: d('2026-12-01T22:15:00Z'),
    kwh: 10,
  });
  assert.equal(r.idleMinutes, 60);
  assert.equal(r.idlePence, 300);
  assert.equal(r.totalPence, 360 + 300);
});

test('peak price applies inside the UK-local window', () => {
  const rule: PricingRule = { ...kwhRule, peak: { start: '16:00', end: '19:00', pricePence: 50 } };
  const base = { bookedStart: d('2026-07-01T15:30:00Z'), bookedEnd: d('2026-07-01T17:00:00Z'), endedAt: d('2026-07-01T16:30:00Z'), kwh: 10 };
  // 15:30 UTC in July = 16:30 BST → peak
  assert.equal(priceSession(rule, { ...base, startedAt: d('2026-07-01T15:30:00Z') }).unitPricePence, 50);
  // 14:30 UTC = 15:30 BST → standard
  assert.equal(priceSession(rule, { ...base, startedAt: d('2026-07-01T14:30:00Z') }).unitPricePence, 36);
});

test('estimate is capped by battery room and the slower of car and charger', () => {
  const e = estimateSession({
    rule: kwhRule,
    start: d('2026-12-01T19:00:00Z'),
    end: d('2026-12-02T07:00:00Z'),
    chargerPowerKw: 7.4,
    batteryKwh: 64,
    startPercent: 30,
  });
  assert.equal(e.kwh, 44.8);
  assert.equal(e.chargePence, Math.round(44.8 * 36));
  const slowCar = estimateSession({ rule: kwhRule, start: d('2026-12-01T19:00:00Z'), end: d('2026-12-01T21:00:00Z'), chargerPowerKw: 22, vehicleMaxAcKw: 7 });
  assert.equal(slowCar.kwh, 12.6);
});

test('kWh from dashboard battery %', () => {
  assert.equal(kwhFromPercent(64, 2, 50), 30.72);
  assert.equal(kwhFromPercent(64, 50, 40), 0);
});

test('booking lifecycle allows only the drawn transitions', () => {
  assert.equal(nextStatus('REQUESTED', 'APPROVE'), 'CONFIRMED');
  assert.equal(nextStatus('CONFIRMED', 'CHECK_IN'), 'CHECKED_IN');
  assert.equal(nextStatus('CHECKED_IN', 'START'), 'CHARGING');
  assert.equal(nextStatus('CHARGING', 'END'), 'COMPLETED');
  assert.equal(nextStatus('COMPLETED', 'SETTLE'), 'SETTLED');
  assert.equal(nextStatus('COMPLETED', 'RAISE_DISPUTE'), 'DISPUTED');
  assert.equal(nextStatus('DISPUTED', 'RESOLVE'), 'SETTLED');
  assert.equal(canTransition('CHARGING', 'CANCEL'), false);
  assert.throws(() => nextStatus('SETTLED', 'APPROVE'), BookingTransitionError);
});

test('cancellation is free until 2 hours before, then 50%', () => {
  const start = d('2026-12-01T19:00:00Z');
  assert.equal(cancellationFee('DRIVER', 1000, start, d('2026-12-01T16:00:00Z')), 0);
  assert.equal(cancellationFee('DRIVER', 1000, start, d('2026-12-01T18:00:00Z')), 500);
  assert.equal(cancellationFee('HOST', 1000, start, d('2026-12-01T18:59:00Z')), 0);
});

test('host approval window is shorter for bookings that start soon', () => {
  const now = d('2026-12-01T11:32:00Z');
  // starts in 13 minutes → 6.5 minutes to answer
  assert.equal(approvalDeadline(now, d('2026-12-01T11:45:00Z')).toISOString(), '2026-12-01T11:38:30.000Z');
  // starts tomorrow → 2 hours
  assert.equal(approvalDeadline(now, d('2026-12-02T11:45:00Z')).toISOString(), '2026-12-01T13:32:00.000Z');
});

test('ledger: capture, settle, payout and refund all balance', () => {
  const split = splitPayment(1260);
  const lines = [...captureLines(split, 'host1')];
  assert.equal(balance(lines, 'HOST_PENDING', 'host1'), 1214);
  lines.push(...settleLines(1214, 'host1'));
  assert.equal(balance(lines, 'HOST_PENDING', 'host1'), 0);
  assert.equal(balance(lines, 'HOST_AVAILABLE', 'host1'), 1214);
  lines.push(...payoutLines(1000, 'host1'));
  assert.equal(balance(lines, 'HOST_AVAILABLE', 'host1'), 214);
  assertBalanced(lines);
  const refund = refundLines(split, 668, 'host1');
  assertBalanced(refund);
  assert.equal(balance(refund, 'REFUNDS'), 668);
  assert.throws(() => refundLines(split, 2000, 'host1'));
});

const weeknights: WeeklyRule[] = [1, 2, 3, 4, 5].flatMap((day) => [
  { dayOfWeek: day, start: '18:00', end: '24:00' },
  { dayOfWeek: (day + 1) % 7, start: '00:00', end: '07:00' },
]);

test('slot checks: overnight across two rules, clashes, buffer, length limits', () => {
  // Tue 1 Dec 2026, 19:00 → Wed 06:00 (GMT)
  const slot = { start: d('2026-12-01T19:00:00Z'), end: d('2026-12-02T06:00:00Z') };
  assert.deepEqual(checkSlot(slot, { rules: weeknights, existing: [] }), { ok: true });
  assert.equal(checkSlot({ start: d('2026-12-01T12:00:00Z'), end: d('2026-12-01T13:00:00Z') }, { rules: weeknights, existing: [] }).reason, 'OUTSIDE_AVAILABILITY');
  assert.equal(checkSlot(slot, { rules: weeknights, existing: [{ start: d('2026-12-02T05:00:00Z'), end: d('2026-12-02T06:30:00Z') }] }).reason, 'CLASHES_WITH_BOOKING');
  assert.equal(
    checkSlot(slot, { rules: weeknights, existing: [{ start: d('2026-12-02T06:10:00Z'), end: d('2026-12-02T06:50:00Z') }], bufferMinutes: 15 }).reason,
    'CLASHES_WITH_BOOKING',
  );
  assert.equal(checkSlot(slot, { rules: weeknights, existing: [], maxMinutes: 240 }).reason, 'TOO_LONG');
  assert.equal(checkSlot(slot, { rules: weeknights, existing: [], now: d('2026-12-01T20:00:00Z') }).reason, 'IN_THE_PAST');
});

test('UK local time conversion handles GMT and BST', () => {
  assert.equal(londonLocalToUtc(d('2026-12-01T12:00:00Z'), 19 * 60).toISOString(), '2026-12-01T19:00:00.000Z');
  assert.equal(londonLocalToUtc(d('2026-07-01T12:00:00Z'), 19 * 60).toISOString(), '2026-07-01T18:00:00.000Z');
  assert.equal(londonLocalToUtc(d('2026-07-01T12:00:00Z'), 30).toISOString(), '2026-06-30T23:30:00.000Z');
  assert.equal(londonClock(d('2026-07-01T23:30:00Z')).dayOfWeek, 4); // 00:30 Thu BST
  assert.equal(inWindow(23 * 60, '22:00', '06:00'), true);
  assert.equal(inWindow(12 * 60, '22:00', '06:00'), false);
});

test('recurring neighbour booking expands to the right days', () => {
  const slots = expandRecurrence({ from: d('2026-11-30T00:00:00Z'), daysOfWeek: [2, 5], startTime: '19:00', durationMinutes: 600, weeks: 2 });
  assert.deepEqual(
    slots.map((s) => s.start.toISOString()),
    ['2026-12-01T19:00:00.000Z', '2026-12-04T19:00:00.000Z', '2026-12-08T19:00:00.000Z', '2026-12-11T19:00:00.000Z'],
  );
  assert.equal(slots[0]!.end.toISOString(), '2026-12-02T05:00:00.000Z');
});

test('geo: distance, check-in radius, public pin fuzzing', () => {
  const home = { lat: 51.5007, lng: -0.1246 };
  assert.ok(Math.abs(distanceMetres(home, { lat: 51.5016, lng: -0.1246 }) - 100) < 2);
  assert.equal(canCheckIn({ lat: 51.5010, lng: -0.1246 }, home), true);
  assert.equal(canCheckIn({ lat: 51.5040, lng: -0.1246 }, home), false);
  const pin = fuzzLocation(home, 'charger-123');
  const moved = distanceMetres(home, pin);
  assert.ok(moved >= 59 && moved <= 151, `moved ${moved}m`);
  assert.deepEqual(fuzzLocation(home, 'charger-123'), pin);
});

test('formatGBP', () => {
  assert.equal(formatGBP(1336), '£13.36');
  assert.equal(formatGBP(5), '£0.05');
  assert.equal(formatGBP(-151), '-£1.51');
});
