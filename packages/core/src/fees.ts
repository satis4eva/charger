import { applyBps, assertPence, UK_VAT_BPS } from './money.ts';

/**
 * Platform fee settings. Defaults: hosts pay a 3% commission, drivers pay a flat 50p booking
 * fee per session, both plus VAT. DBS Group also earns the DPayments processing margin, so
 * platform fees stay low.
 *
 * The driver fee is max(driverServiceBps × charge, driverServiceMinPence): set the percentage
 * to 0 for a flat fee (the default), or use both for "x%, minimum y".
 * Change them with FEE_HOST_COMMISSION_BPS (1–5% = 100–500), FEE_DRIVER_SERVICE_BPS and
 * FEE_DRIVER_SERVICE_MIN_PENCE on the API.
 */
export interface FeeConfig {
  hostCommissionBps: number;
  driverServiceBps: number;
  driverServiceMinPence: number;
  vatBps: number;
}

export const DEFAULT_FEES: FeeConfig = {
  hostCommissionBps: 300,
  driverServiceBps: 0,
  driverServiceMinPence: 50,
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
