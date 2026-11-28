import { createHash, randomInt } from 'node:crypto';

const REF_CHARS = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

/** Short booking reference people can read out on the phone, e.g. CHG-7K2Q9. */
export function bookingRef(): string {
  let s = '';
  for (let i = 0; i < 5; i++) s += REF_CHARS[randomInt(REF_CHARS.length)];
  return `CHG-${s}`;
}

export function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

export function sixDigitCode(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, '0');
}

export function normaliseUkPhone(input: string): string {
  const digits = input.replace(/[^\d+]/g, '');
  if (digits.startsWith('+')) return digits;
  if (digits.startsWith('07')) return `+44${digits.slice(1)}`;
  if (digits.startsWith('44')) return `+${digits}`;
  return digits;
}

export function normalisePostcode(input: string): string {
  const s = input.toUpperCase().replace(/\s+/g, '');
  return s.length > 3 ? `${s.slice(0, -3)} ${s.slice(-3)}` : s;
}

export function normaliseReg(input: string): string {
  return input.toUpperCase().replace(/\s+/g, '');
}
