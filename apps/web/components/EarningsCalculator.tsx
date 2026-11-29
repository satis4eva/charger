'use client';

import { splitPayment, formatGBP } from '@charger/core';
import Link from 'next/link';
import { useState } from 'react';

/** Rough yearly earnings for a host, after the platform's 10% + VAT commission and their own electricity cost. */
export function EarningsCalculator() {
  const [price, setPrice] = useState(36);
  const [tariff, setTariff] = useState(7);
  const [sessions, setSessions] = useState(3);
  const [kwh, setKwh] = useState(30);

  const perSession = splitPayment(Math.round(price * kwh));
  const energyCost = Math.round(tariff * kwh);
  const profitPerSession = perSession.hostNetPence - energyCost;
  const yearly = profitPerSession * sessions * 52;

  const slider = (label: string, value: number, set: (n: number) => void, min: number, max: number, unit: string, step = 1) => (
    <label className="block">
      <span className="flex justify-between text-sm">
        <span className="font-medium">{label}</span>
        <span className="text-ink-soft">{value}{unit}</span>
      </span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => set(Number(e.target.value))} className="mt-2 w-full accent-brand-700" />
    </label>
  );

  return (
    <div className="card grid gap-8 p-6 md:grid-cols-2 md:p-10">
      <div>
        <h2 className="text-2xl font-bold">How much could your charger earn?</h2>
        <p className="mt-2 text-ink-soft">Move the sliders. Based on your price, your own electricity cost and how often it’s booked.</p>
        <div className="mt-6 space-y-5">
          {slider('Your price', price, setPrice, 20, 70, 'p/kWh')}
          {slider('Your electricity cost', tariff, setTariff, 5, 30, 'p/kWh')}
          {slider('Sessions per week', sessions, setSessions, 1, 14, '')}
          {slider('Average charge', kwh, setKwh, 10, 60, ' kWh', 5)}
        </div>
      </div>
      <div className="flex flex-col justify-center rounded-2xl bg-brand-50 p-6">
        <p className="text-sm font-medium text-brand-800">Estimated profit per year</p>
        <p className="mt-1 text-5xl font-extrabold text-brand-800">{formatGBP(Math.max(0, yearly)).replace(/\.\d\d$/, '')}</p>
        <dl className="mt-6 space-y-2 text-sm">
          <div className="flex justify-between"><dt>Driver pays per session</dt><dd>{formatGBP(perSession.chargePence)}</dd></div>
          <div className="flex justify-between"><dt>EVShare fee (10% + VAT)</dt><dd>−{formatGBP(perSession.hostCommissionNetPence + perSession.hostCommissionVatPence)}</dd></div>
          <div className="flex justify-between"><dt>Your electricity</dt><dd>−{formatGBP(energyCost)}</dd></div>
          <div className="flex justify-between border-t border-brand-200 pt-2 font-semibold"><dt>Your profit per session</dt><dd>{formatGBP(profitPerSession)}</dd></div>
        </dl>
        <p className="mt-4 text-xs text-ink-soft">An estimate, not a promise. Up to £1,000 a year of trading income may be tax-free under HMRC’s trading allowance — check your own situation.</p>
        <Link href="/host" className="btn-primary mt-6">List your charger</Link>
      </div>
    </div>
  );
}
