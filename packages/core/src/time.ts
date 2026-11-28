// Time helpers. Hosts set times in UK local time; storage is always UTC.

const LONDON = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/London',
  hour: '2-digit',
  minute: '2-digit',
  weekday: 'short',
  hourCycle: 'h23',
});

const WEEKDAYS: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

/** Minutes after local midnight in Europe/London, and the local day of week. */
export function londonClock(date: Date): { minutes: number; dayOfWeek: number } {
  const parts = LONDON.formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '0';
  return {
    minutes: Number(get('hour')) * 60 + Number(get('minute')),
    dayOfWeek: WEEKDAYS[get('weekday')] ?? 0,
  };
}

export function parseTimeOfDay(value: string): number {
  const match = /^(\d{2}):(\d{2})$/.exec(value);
  if (!match) throw new RangeError(`Time must be HH:MM, got "${value}"`);
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (h > 24 || m > 59 || (h === 24 && m > 0)) throw new RangeError(`Invalid time "${value}"`);
  return h * 60 + m;
}

/** True when a local minute-of-day falls inside [start, end), handling windows that cross midnight. */
export function inWindow(minuteOfDay: number, start: string, end: string): boolean {
  const s = parseTimeOfDay(start);
  const e = parseTimeOfDay(end);
  if (s === e) return true;
  return s < e ? minuteOfDay >= s && minuteOfDay < e : minuteOfDay >= s || minuteOfDay < e;
}

export function minutesBetween(a: Date, b: Date): number {
  return (b.getTime() - a.getTime()) / 60000;
}
