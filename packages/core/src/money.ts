// All money is integer pence. Basis points (bps): 10000 = 100%.

export const UK_VAT_BPS = 2000;

/** Apply a basis-point rate, rounding half up to the nearest penny. */
export function applyBps(pence: number, bps: number): number {
  return Math.round((pence * bps) / 10000);
}

export function formatGBP(pence: number): string {
  const sign = pence < 0 ? '-' : '';
  const abs = Math.abs(pence);
  return `${sign}£${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, '0')}`;
}

export function assertPence(value: number, name = 'amount'): void {
  if (!Number.isInteger(value) || value < 0) {
    throw new RangeError(`${name} must be a non-negative whole number of pence, got ${value}`);
  }
}
