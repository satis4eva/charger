'use client';

import type { HostCharger } from '@charger/api-client';
import type { WeeklyRule } from '@charger/core';
import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import { Suspense, useCallback, useEffect, useState } from 'react';
import { AvailabilityEditor, cleanDraft, DetailsFields, emptyDraft, PhotosField, PricingFields, type ListingDraft } from '@/components/ChargerForm';
import { ErrorNote, PageTitle } from '@/components/ui';
import { api } from '@/lib/api';
import { PhoneVerify } from '@/components/PhoneVerify';
import { RequireAuth, useAuth } from '@/lib/auth';

function Manage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const justLive = useSearchParams().get('live') === '1';
  const [c, setC] = useState<HostCharger | null>(null);
  const [draft, setDraft] = useState<ListingDraft>(emptyDraft);
  const [pricing, setPricing] = useState({ type: 'KWH' as 'KWH' | 'HOUR' | 'FLAT', pricePence: 36, minFeePence: 100, idleFeePencePerHour: 0 });
  const [rules, setRules] = useState<WeeklyRule[]>([]);
  const [saved, setSaved] = useState<string>();
  const [error, setError] = useState<unknown>();

  const load = useCallback(async () => {
    const x = await api.host.charger(id);
    setC(x);
    setDraft({ ...emptyDraft, ...(Object.fromEntries(Object.entries(x).filter(([, v]) => v !== null)) as Partial<ListingDraft>), hasPermission: true });
    if (x.pricing) setPricing({ type: x.pricing.type, pricePence: x.pricing.pricePence, minFeePence: x.pricing.minFeePence, idleFeePencePerHour: x.pricing.idleFeePencePerHour });
    setRules((x.availability ?? []).map(({ dayOfWeek, start, end }) => ({ dayOfWeek, start, end })));
  }, [id]);
  useEffect(() => {
    load();
  }, [load]);

  const save = (label: string, fn: () => Promise<unknown>) => async () => {
    setError(undefined);
    setSaved(undefined);
    try {
      await fn();
      await load();
      setSaved(label);
    } catch (e) {
      setError(e);
    }
  };

  if (!c) return <div className="p-10 text-center text-ink-faint">Loading…</div>;
  const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=360x360&data=${encodeURIComponent(`charger://qr/${c.qrToken}`)}`;

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-10">
      {user && !user.phoneVerified && c.status !== 'LIVE' && (
        <section className="card border border-amber-200 bg-amber-50 p-5">
          <h2 className="font-semibold text-amber-900">Verify your phone number to go live</h2>
          <p className="mb-3 mt-1 text-sm text-amber-900">We text you about booking requests, and drivers need to know hosts are real. It takes a minute.</p>
          <PhoneVerify />
        </section>
      )}
      <PageTitle
        title={c.title}
        subtitle={`${c.town} · ${c.status}`}
        action={
          <div className="flex gap-2">
            {c.status === 'LIVE' ? (
              <>
                <Link href={`/chargers/${c.id}`} className="btn-secondary">View listing</Link>
                <button className="btn-secondary" onClick={save('Paused', () => api.host.pause(c.id))}>Pause</button>
              </>
            ) : (
              <button className="btn-primary" onClick={save('Live', () => api.host.publish(c.id))}>Go live</button>
            )}
          </div>
        }
      />
      {justLive && <p className="rounded-xl bg-brand-50 p-3 text-sm text-brand-800">Your charger is live. Print the QR sticker below and put it next to the charger.</p>}
      {saved && <p className="rounded-xl bg-brand-50 p-3 text-sm text-brand-800">Saved: {saved}</p>}
      <ErrorNote error={error} />

      <section className="card p-6">
        <h2 className="mb-4 text-lg font-semibold">Details</h2>
        <DetailsFields d={draft} set={(p) => setDraft({ ...draft, ...p })} />
        <button className="btn-primary mt-4" onClick={save('Details', () => api.host.updateCharger(c.id, cleanDraft({ ...draft, photos: draft.photos })))}>Save details</button>
      </section>

      <section className="card p-6">
        <h2 className="mb-4 text-lg font-semibold">Photos</h2>
        <PhotosField photos={draft.photos} onChange={(photos) => setDraft({ ...draft, photos })} />
        <button className="btn-primary mt-4" onClick={save('Photos', () => api.host.updateCharger(c.id, { photos: draft.photos }))}>Save photos</button>
      </section>

      <section className="card p-6">
        <h2 className="mb-4 text-lg font-semibold">Price</h2>
        <PricingFields value={pricing} onChange={setPricing} />
        <button className="btn-primary mt-4" onClick={save('Price', () => api.host.setPricing(c.id, pricing))}>Save price</button>
        <p className="hint">New prices apply to new bookings. Existing bookings keep the price they were booked at.</p>
      </section>

      <section className="card p-6">
        <h2 className="mb-4 text-lg font-semibold">Availability</h2>
        <AvailabilityEditor rules={rules} onChange={setRules} />
        <button className="btn-primary mt-4" onClick={save('Availability', () => api.host.setAvailability(c.id, rules))}>Save availability</button>
      </section>

      <section className="card grid gap-6 p-6 md:grid-cols-[180px_1fr]">
        <img src={qrUrl} alt="QR code sticker" className="h-44 w-44 rounded-xl border border-ink/10" />
        <div>
          <h2 className="text-lg font-semibold">QR check-in sticker</h2>
          <p className="mt-1 text-sm text-ink-soft">Drivers scan this with the EVShare app to check in, even if their phone’s location is off. Print it and stick it next to the charger.</p>
          <a href={qrUrl} target="_blank" rel="noreferrer" className="btn-secondary mt-3">Open to print</a>
        </div>
      </section>
    </div>
  );
}

export default function ManageChargerPage() {
  return <RequireAuth role="HOST"><Suspense><Manage /></Suspense></RequireAuth>;
}
