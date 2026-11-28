'use client';

import { CONNECTOR_LABEL, type Vehicle } from '@charger/api-client';
import { CONNECTORS, type Connector } from '@charger/core';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { ErrorNote, PageTitle } from '@/components/ui';
import { api } from '@/lib/api';
import { RequireAuth } from '@/lib/auth';

function VehiclesInner() {
  const router = useRouter();
  const next = useSearchParams().get('next');
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [cards, setCards] = useState<Array<{ id: string; brand: string; last4: string; expMonth: number; expYear: number }>>([]);
  const [reg, setReg] = useState('');
  const [form, setForm] = useState<{ make: string; model: string; connector: Connector; batteryKwh: string; maxAcKw: string } | null>(null);
  const [error, setError] = useState<unknown>();

  const load = () => {
    api.me.vehicles().then(setVehicles);
    api.me.cards().then(setCards).catch(() => setCards([]));
  };
  useEffect(load, []);

  async function lookup() {
    setError(undefined);
    try {
      const v = await api.me.lookupVehicle(reg);
      setForm({ make: v.make ?? '', model: v.model ?? '', connector: v.connector ?? 'TYPE2_SOCKET', batteryKwh: v.batteryKwh ? String(v.batteryKwh) : '', maxAcKw: '' });
    } catch (e) {
      setError(e);
      setForm({ make: '', model: '', connector: 'TYPE2_SOCKET', batteryKwh: '', maxAcKw: '' });
    }
  }

  async function save() {
    if (!form) return;
    setError(undefined);
    try {
      await api.me.addVehicle({
        registration: reg,
        make: form.make || undefined,
        model: form.model || undefined,
        connector: form.connector,
        batteryKwh: form.batteryKwh ? Number(form.batteryKwh) : undefined,
        maxAcKw: form.maxAcKw ? Number(form.maxAcKw) : undefined,
      });
      setReg('');
      setForm(null);
      load();
      if (next && cards.length) router.push(next);
    } catch (e) {
      setError(e);
    }
  }

  async function addCard() {
    const s = await api.me.startCardSetup();
    if (s.hostedUrl && !s.hostedUrl.startsWith('about:')) window.location.href = s.hostedUrl;
    else load(); // test mode: a test card is already on file
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <PageTitle title="Your cars and payment" subtitle="We use your car’s battery size to estimate each charge." />

      <section className="card p-6">
        <h2 className="font-semibold">Cars</h2>
        <ul className="mt-3 divide-y divide-ink/5">
          {vehicles.map((v) => (
            <li key={v.id} className="flex items-center justify-between py-3">
              <div>
                <p className="font-semibold">{v.registration} {v.isDefault && <span className="chip ml-1">Default</span>}</p>
                <p className="text-sm text-ink-soft">{[v.make, v.model].filter(Boolean).join(' ') || 'Unknown model'} · {CONNECTOR_LABEL[v.connector]}{v.batteryKwh ? ` · ${v.batteryKwh} kWh` : ''}</p>
              </div>
              <button className="text-sm text-red-700" onClick={async () => { await api.me.removeVehicle(v.id); load(); }}>Remove</button>
            </li>
          ))}
        </ul>
        <div className="mt-4 flex gap-2">
          <input className="input uppercase" placeholder="Number plate" value={reg} onChange={(e) => setReg(e.target.value.toUpperCase())} />
          <button className="btn-secondary" onClick={lookup} disabled={reg.length < 2}>Look up</button>
        </div>
        {form && (
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            <label><span className="label">Make</span><input className="input" value={form.make} onChange={(e) => setForm({ ...form, make: e.target.value })} /></label>
            <label><span className="label">Model</span><input className="input" value={form.model} onChange={(e) => setForm({ ...form, model: e.target.value })} /></label>
            <label><span className="label">Charging inlet</span>
              <select className="input" value={form.connector} onChange={(e) => setForm({ ...form, connector: e.target.value as Connector })}>
                {CONNECTORS.filter((c) => c !== 'TYPE2_TETHERED').map((c) => <option key={c} value={c}>{c === 'TYPE2_SOCKET' ? 'Type 2' : CONNECTOR_LABEL[c]}</option>)}
              </select>
            </label>
            <label><span className="label">Battery size (kWh)</span><input className="input" inputMode="decimal" value={form.batteryKwh} onChange={(e) => setForm({ ...form, batteryKwh: e.target.value })} /><span className="hint">Makes estimates and photo-based billing accurate.</span></label>
            <button className="btn-primary md:col-span-2" onClick={save}>Save car</button>
          </div>
        )}
        <div className="mt-3"><ErrorNote error={error} /></div>
      </section>

      <section className="card mt-6 p-6">
        <h2 className="font-semibold">Payment card</h2>
        {cards.length ? (
          <ul className="mt-3 space-y-2">
            {cards.map((c) => <li key={c.id} className="text-sm">{c.brand.toUpperCase()} ending {c.last4} · expires {c.expMonth}/{c.expYear}</li>)}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-ink-soft">Add a card before your first booking. We only hold money when you book.</p>
        )}
        <button className="btn-secondary mt-4" onClick={addCard}>{cards.length ? 'Add another card' : 'Add a card'}</button>
        {next && vehicles.length > 0 && cards.length > 0 && <button className="btn-primary ml-2 mt-4" onClick={() => router.push(next)}>Continue booking</button>}
      </section>
    </div>
  );
}

export default function VehiclesPage() {
  return <RequireAuth><Suspense><VehiclesInner /></Suspense></RequireAuth>;
}
