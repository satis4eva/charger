'use client';

import { CONNECTOR_LABEL } from '@charger/api-client';
import { CONNECTORS, type BookingMode, type Connector, type WeeklyRule } from '@charger/core';
import { useState } from 'react';
import { api } from '@/lib/api';
import { DAYS } from '@/lib/format';

export interface ListingDraft {
  title: string;
  description: string;
  addressLine1: string;
  addressLine2: string;
  town: string;
  postcode: string;
  connector: Connector;
  powerKw: number;
  make: string;
  model: string;
  photos: string[];
  accessNotes: string;
  parkingNotes: string;
  houseRules: string;
  instantBook: boolean;
  allowUnattended: boolean;
  modes: BookingMode[];
  minMinutes: number;
  maxMinutes: number;
  hasPermission: boolean;
}

export const emptyDraft: ListingDraft = {
  title: '',
  description: '',
  addressLine1: '',
  addressLine2: '',
  town: '',
  postcode: '',
  connector: 'TYPE2_TETHERED',
  powerKw: 7,
  make: '',
  model: '',
  photos: [],
  accessNotes: '',
  parkingNotes: '',
  houseRules: '',
  instantBook: false,
  allowUnattended: true,
  modes: ['NEIGHBOUR', 'DESTINATION'],
  minMinutes: 60,
  maxMinutes: 720,
  hasPermission: false,
};

/** Strip empty strings so optional fields pass validation. */
export function cleanDraft(d: ListingDraft) {
  return Object.fromEntries(Object.entries(d).filter(([, v]) => v !== '')) as Partial<ListingDraft>;
}

export function DetailsFields({ d, set }: { d: ListingDraft; set: (p: Partial<ListingDraft>) => void }) {
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <label className="md:col-span-2"><span className="label">Listing title</span><input className="input" placeholder="e.g. Driveway 7kW wallbox near the station" value={d.title} onChange={(e) => set({ title: e.target.value })} /></label>
      <label><span className="label">Address</span><input className="input" autoComplete="address-line1" value={d.addressLine1} onChange={(e) => set({ addressLine1: e.target.value })} /></label>
      <label><span className="label">Address line 2</span><input className="input" autoComplete="address-line2" value={d.addressLine2} onChange={(e) => set({ addressLine2: e.target.value })} /></label>
      <label><span className="label">Town</span><input className="input" value={d.town} onChange={(e) => set({ town: e.target.value })} /></label>
      <label><span className="label">Postcode</span><input className="input uppercase" value={d.postcode} onChange={(e) => set({ postcode: e.target.value.toUpperCase() })} /><span className="hint">Drivers only see a rough location until a booking is confirmed.</span></label>
      <label><span className="label">Connector</span>
        <select className="input" value={d.connector} onChange={(e) => set({ connector: e.target.value as Connector })}>
          {CONNECTORS.map((c) => <option key={c} value={c}>{CONNECTOR_LABEL[c]}</option>)}
        </select>
      </label>
      <label><span className="label">Power</span>
        <select className="input" value={d.powerKw} onChange={(e) => set({ powerKw: Number(e.target.value) })}>
          {[3.6, 7, 7.4, 11, 22, 50].map((k) => <option key={k} value={k}>{k} kW</option>)}
        </select>
      </label>
      <label><span className="label">Charger make</span><input className="input" placeholder="Ohme, Zappi, Pod Point…" value={d.make} onChange={(e) => set({ make: e.target.value })} /></label>
      <label><span className="label">Model</span><input className="input" value={d.model} onChange={(e) => set({ model: e.target.value })} /></label>
      <label className="md:col-span-2"><span className="label">Description</span><textarea className="input" rows={3} value={d.description} onChange={(e) => set({ description: e.target.value })} /></label>
      <label className="md:col-span-2"><span className="label">Parking</span><input className="input" placeholder="Driveway, room for one car, lit at night" value={d.parkingNotes} onChange={(e) => set({ parkingNotes: e.target.value })} /></label>
      <label className="md:col-span-2"><span className="label">Access instructions (private)</span><textarea className="input" rows={2} placeholder="Gate code, where the charger is, how to unlock it" value={d.accessNotes} onChange={(e) => set({ accessNotes: e.target.value })} /><span className="hint">Only shown to drivers with a confirmed booking.</span></label>
      <label className="md:col-span-2"><span className="label">House rules</span><textarea className="input" rows={2} value={d.houseRules} onChange={(e) => set({ houseRules: e.target.value })} /></label>
    </div>
  );
}

export function PhotosField({ photos, onChange }: { photos: string[]; onChange: (p: string[]) => void }) {
  const [busy, setBusy] = useState(false);
  return (
    <div>
      <div className="grid grid-cols-3 gap-3">
        {photos.map((p) => (
          <div key={p} className="relative aspect-[4/3] overflow-hidden rounded-xl bg-brand-50">
            <img src={p} alt="" className="h-full w-full object-cover" />
            <button onClick={() => onChange(photos.filter((x) => x !== p))} className="absolute right-1 top-1 rounded-full bg-white/90 px-2 text-xs">✕</button>
          </div>
        ))}
        <label className="flex aspect-[4/3] cursor-pointer items-center justify-center rounded-xl border-2 border-dashed border-brand-200 text-sm text-brand-700">
          {busy ? 'Uploading…' : '+ Add photo'}
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              setBusy(true);
              try {
                onChange([...photos, await api.uploads.upload('charger', f, f.type)]);
              } finally {
                setBusy(false);
              }
            }}
          />
        </label>
      </div>
      <p className="hint">Show the charger, the cable and the parking space. Good photos get more bookings.</p>
    </div>
  );
}

export function AvailabilityEditor({ rules, onChange }: { rules: WeeklyRule[]; onChange: (r: WeeklyRule[]) => void }) {
  const preset = (name: 'evenings' | 'always' | 'workday') => {
    const days = [0, 1, 2, 3, 4, 5, 6];
    if (name === 'always') onChange(days.map((d) => ({ dayOfWeek: d, start: '00:00', end: '24:00' })));
    if (name === 'evenings') onChange(days.flatMap((d) => [{ dayOfWeek: d, start: '00:00', end: '07:00' }, { dayOfWeek: d, start: '18:00', end: '24:00' }]));
    if (name === 'workday') onChange([1, 2, 3, 4, 5].map((d) => ({ dayOfWeek: d, start: '09:00', end: '17:00' })));
  };
  return (
    <div>
      <div className="mb-3 flex flex-wrap gap-2 text-sm">
        <button className="btn-secondary py-1.5" onClick={() => preset('evenings')}>Evenings & overnight</button>
        <button className="btn-secondary py-1.5" onClick={() => preset('workday')}>Weekdays 9–5</button>
        <button className="btn-secondary py-1.5" onClick={() => preset('always')}>Any time</button>
      </div>
      <div className="space-y-2">
        {DAYS.map((label, day) => {
          const mine = rules.filter((r) => r.dayOfWeek === day);
          return (
            <div key={label} className="flex flex-wrap items-center gap-2 text-sm">
              <span className="w-10 font-semibold">{label}</span>
              {mine.map((r, i) => (
                <span key={i} className="flex items-center gap-1 rounded-lg bg-brand-50 px-2 py-1">
                  <input type="time" className="bg-transparent" value={r.start} onChange={(e) => onChange(rules.map((x) => (x === r ? { ...x, start: e.target.value } : x)))} />–
                  <input type="time" className="bg-transparent" value={r.end === '24:00' ? '23:59' : r.end} onChange={(e) => onChange(rules.map((x) => (x === r ? { ...x, end: e.target.value === '23:59' ? '24:00' : e.target.value } : x)))} />
                  <button onClick={() => onChange(rules.filter((x) => x !== r))} aria-label="Remove">✕</button>
                </span>
              ))}
              <button className="text-brand-700" onClick={() => onChange([...rules, { dayOfWeek: day, start: '18:00', end: '24:00' }])}>+ add</button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function PricingFields({ value, onChange }: { value: { type: 'KWH' | 'HOUR' | 'FLAT'; pricePence: number; minFeePence: number; idleFeePencePerHour: number }; onChange: (v: typeof value) => void }) {
  const [tariff, setTariff] = useState('');
  const [suggest, setSuggest] = useState<number | null>(null);
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <label><span className="label">Charge by</span>
        <select className="input" value={value.type} onChange={(e) => onChange({ ...value, type: e.target.value as typeof value.type })}>
          <option value="KWH">Per kWh (recommended)</option>
          <option value="HOUR">Per hour</option>
          <option value="FLAT">Flat fee per session</option>
        </select>
      </label>
      <label><span className="label">Price (pence{value.type === 'KWH' ? ' per kWh' : value.type === 'HOUR' ? ' per hour' : ''})</span>
        <input className="input" type="number" min={1} value={value.pricePence} onChange={(e) => onChange({ ...value, pricePence: Number(e.target.value) })} />
      </label>
      <label><span className="label">Minimum per session (pence)</span><input className="input" type="number" min={0} value={value.minFeePence} onChange={(e) => onChange({ ...value, minFeePence: Number(e.target.value) })} /></label>
      <label><span className="label">Overstay fee (pence per hour)</span><input className="input" type="number" min={0} value={value.idleFeePencePerHour} onChange={(e) => onChange({ ...value, idleFeePencePerHour: Number(e.target.value) })} /><span className="hint">Charged if the driver stays 15+ minutes past their booking.</span></label>
      {value.type === 'KWH' && (
        <div className="rounded-xl bg-brand-50 p-3 text-sm md:col-span-2">
          <p className="font-medium">Price helper</p>
          <div className="mt-2 flex items-center gap-2">
            <span>My electricity costs</span>
            <input className="input w-24 py-1" type="number" value={tariff} onChange={(e) => setTariff(e.target.value)} />
            <span>p/kWh</span>
            <button className="btn-secondary py-1" disabled={!tariff} onClick={async () => setSuggest((await api.chargers.rateCalculator(Number(tariff))).suggestedPencePerKwh)}>Suggest</button>
          </div>
          {suggest && (
            <p className="mt-2">Try <b>{suggest}p/kWh</b> — covers your electricity and our fee, and leaves you about 10p/kWh. <button className="font-semibold text-brand-700" onClick={() => onChange({ ...value, pricePence: suggest })}>Use it</button></p>
          )}
        </div>
      )}
    </div>
  );
}
