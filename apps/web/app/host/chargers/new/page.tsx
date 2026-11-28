'use client';

import type { WeeklyRule } from '@charger/core';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { AvailabilityEditor, cleanDraft, DetailsFields, emptyDraft, PhotosField, PricingFields, type ListingDraft } from '@/components/ChargerForm';
import { ErrorNote } from '@/components/ui';
import { api } from '@/lib/api';
import { RequireAuth, useAuth } from '@/lib/auth';

const STEPS = ['Your charger', 'Photos', 'Price', 'When it’s free', 'Go live'];

function Wizard() {
  const router = useRouter();
  const { user, reload } = useAuth();
  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState<ListingDraft>(emptyDraft);
  const [id, setId] = useState<string>();
  const [pricing, setPricing] = useState({ type: 'KWH' as 'KWH' | 'HOUR' | 'FLAT', pricePence: 36, minFeePence: 100, idleFeePencePerHour: 300 });
  const [rules, setRules] = useState<WeeklyRule[]>([0, 1, 2, 3, 4, 5, 6].flatMap((d) => [{ dayOfWeek: d, start: '00:00', end: '07:00' }, { dayOfWeek: d, start: '18:00', end: '24:00' }]));
  const [error, setError] = useState<unknown>();
  const [busy, setBusy] = useState(false);
  const set = (p: Partial<ListingDraft>) => setDraft({ ...draft, ...p });

  async function next() {
    setBusy(true);
    setError(undefined);
    try {
      if (!user?.roles.includes('HOST')) {
        await api.me.becomeHost();
        await reload();
      }
      if (step === 0) {
        if (id) await api.host.updateCharger(id, cleanDraft(draft));
        else setId((await api.host.createCharger(cleanDraft(draft))).id);
      }
      if (step === 1 && id) await api.host.updateCharger(id, { photos: draft.photos });
      if (step === 2 && id) await api.host.setPricing(id, pricing);
      if (step === 3 && id) {
        await api.host.setAvailability(id, rules);
        await api.host.updateCharger(id, { instantBook: draft.instantBook, allowUnattended: draft.allowUnattended, modes: draft.modes, minMinutes: draft.minMinutes, maxMinutes: draft.maxMinutes });
      }
      if (step === 4 && id) {
        await api.host.publish(id);
        router.push(`/host/chargers/${id}?live=1`);
        return;
      }
      setStep(step + 1);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <ol className="mb-8 flex gap-2">
        {STEPS.map((s, i) => (
          <li key={s} className="flex-1">
            <div className={`h-1.5 rounded-full ${i <= step ? 'bg-brand-600' : 'bg-brand-100'}`} />
            <p className={`mt-2 text-xs ${i === step ? 'font-semibold text-ink' : 'text-ink-faint'}`}>{s}</p>
          </li>
        ))}
      </ol>
      <div className="card p-6 md:p-8">
        <h1 className="mb-6 text-2xl font-bold">{STEPS[step]}</h1>

        {step === 0 && (
          <>
            <DetailsFields d={draft} set={set} />
            <label className="mt-6 flex items-start gap-2 text-sm">
              <input type="checkbox" className="mt-1 accent-brand-700" checked={draft.hasPermission} onChange={(e) => set({ hasPermission: e.target.checked })} />
              <span>I own this property, or my landlord has agreed to me sharing the charger. It is not on public or council land, and it was installed by a qualified electrician.</span>
            </label>
          </>
        )}
        {step === 1 && <PhotosField photos={draft.photos} onChange={(photos) => set({ photos })} />}
        {step === 2 && <PricingFields value={pricing} onChange={setPricing} />}
        {step === 3 && (
          <div className="space-y-6">
            <AvailabilityEditor rules={rules} onChange={setRules} />
            <div className="space-y-3 border-t border-ink/10 pt-6 text-sm">
              <label className="flex items-center gap-2"><input type="checkbox" className="accent-brand-700" checked={draft.instantBook} onChange={(e) => set({ instantBook: e.target.checked })} /> <span><b>Instant Book</b> — drivers can book without waiting for you (gets more bookings)</span></label>
              <label className="flex items-center gap-2"><input type="checkbox" className="accent-brand-700" checked={draft.allowUnattended} onChange={(e) => set({ allowUnattended: e.target.checked })} /> Drivers can charge when I’m not home</label>
              <label className="flex items-center gap-2"><input type="checkbox" className="accent-brand-700" checked={draft.modes.includes('NEIGHBOUR')} onChange={(e) => set({ modes: e.target.checked ? [...new Set([...draft.modes, 'NEIGHBOUR' as const])] : draft.modes.filter((m) => m !== 'NEIGHBOUR') })} /> Accept regular weekly bookings from neighbours</label>
              <div className="grid grid-cols-2 gap-3 pt-2">
                <label><span className="label">Shortest booking</span><select className="input" value={draft.minMinutes} onChange={(e) => set({ minMinutes: Number(e.target.value) })}>{[30, 60, 120, 180].map((m) => <option key={m} value={m}>{m < 60 ? `${m} min` : `${m / 60} h`}</option>)}</select></label>
                <label><span className="label">Longest booking</span><select className="input" value={draft.maxMinutes} onChange={(e) => set({ maxMinutes: Number(e.target.value) })}>{[240, 480, 720, 1440].map((m) => <option key={m} value={m}>{m / 60} h</option>)}</select></label>
              </div>
            </div>
          </div>
        )}
        {step === 4 && (
          <div className="space-y-2 text-sm">
            <p>Before your charger goes live we check:</p>
            <ul className="list-disc space-y-1 pl-5 text-ink-soft">
              <li>Price, photos and availability are set</li>
              <li>Your phone number is verified</li>
              <li>Payouts are set up (ID check and bank account) so we can pay you</li>
            </ul>
            <p className="pt-2">If anything is missing we’ll tell you what to do.</p>
          </div>
        )}

        <div className="mt-6"><ErrorNote error={error} /></div>
        <div className="mt-6 flex justify-between">
          <button className="btn-secondary" disabled={step === 0} onClick={() => setStep(step - 1)}>Back</button>
          <button className="btn-primary" disabled={busy || (step === 0 && !draft.hasPermission)} onClick={next}>{busy ? 'Saving…' : step === 4 ? 'Go live' : 'Save and continue'}</button>
        </div>
      </div>
    </div>
  );
}

export default function NewChargerPage() {
  return <RequireAuth><Wizard /></RequireAuth>;
}
