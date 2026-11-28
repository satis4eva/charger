import { applyBps, assertPence, UK_VAT_BPS } from './money.ts';

/**
 * Platform fee settings. Defaults match the spec proposal:
 * hosts pay 10% commission, drivers pay a 5% service fee (minimum 30p), both plus VAT.
 * Admins can change these per brand or per host in the admin console.
 */
export interface FeeConfig {
  hostCommissionBps: number;
  driverServiceBps: number;
  driverServiceMinPence: number;
  vatBps: number;
}

export const DEFAULT_FEES: FeeConfig = {
  hostCommissionBps: 1000,
  driverServiceBps: 500,
  driverServiceMinPence: 30,
  vatBps: UK_VAT_BPS,
};

export interface FeeSplit {
  /** What the host's price works out to for this session. */
  chargePence: number;
  driverFeeNetPence: number;
  driverFeeVatPence: number;
  /** Total taken from the driver's card. */
  driverTotalPence: number;
  hostCommissionNetPence: number;
  hostCommissionVatPence: number;
  /** Paid into the host's wallet. */
  hostNetPence: number;
  /** DBS Group revenue excluding VAT. */
  platformNetPence: number;
  /** VAT owed to HMRC on the platform's fees. */
  vatPence: number;
}

export function splitPayment(chargePence: number, fees: FeeConfig = DEFAULT_FEES): FeeSplit {
  assertPence(chargePence, 'chargePence');
  if (chargePence === 0) {
    return {
      chargePence: 0,
      driverFeeNetPence: 0,
      driverFeeVatPence: 0,
      driverTotalPence: 0,
      hostCommissionNetPence: 0,
      hostCommissionVatPence: 0,
      hostNetPence: 0,
      platformNetPence: 0,
      vatPence: 0,
    };
  }
  const driverFeeNetPence = Math.max(applyBps(chargePence, fees.driverServiceBps), fees.driverServiceMinPence);
  const driverFeeVatPence = applyBps(driverFeeNetPence, fees.vatBps);
  const hostCommissionNetPence = applyBps(chargePence, fees.hostCommissionBps);
  const hostCommissionVatPence = applyBps(hostCommissionNetPence, fees.vatBps);
  const hostNetPence = chargePence - hostCommissionNetPence - hostCommissionVatPence;
  return {
    chargePence,
    driverFeeNetPence,
    driverFeeVatPence,
    driverTotalPence: chargePence + driverFeeNetPence + driverFeeVatPence,
    hostCommissionNetPence,
    hostCommissionVatPence,
    hostNetPence,
    platformNetPence: driverFeeNetPence + hostCommissionNetPence,
    vatPence: driverFeeVatPence + hostCommissionVatPence,
  };
}
