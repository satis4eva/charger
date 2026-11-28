const day = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', weekday: 'short', day: 'numeric', month: 'short' });
const time = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', hour: '2-digit', minute: '2-digit' });

export function fmtSlot(start: string | Date, end: string | Date) {
  const a = new Date(start);
  const b = new Date(end);
  return day.format(a) === day.format(b) ? `${day.format(a)}, ${time.format(a)}–${time.format(b)}` : `${day.format(a)} ${time.format(a)} – ${day.format(b)} ${time.format(b)}`;
}

export function fmtTime(d: string | Date) {
  return time.format(new Date(d));
}
