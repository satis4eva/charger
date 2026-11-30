'use client';

import type { BookingListItem, HostCharger, Wallet } from '@charger/api-client';
import { priceLabel } from '@charger/api-client';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { EarningsCalculator } from '@/components/EarningsCalculator';
import { Empty, ErrorNote, PageTitle, Stat, StatusBadge } from '@/components/ui';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { fmtSlot, formatGBP } from '@/lib/format';

function HostLanding() {
  const { user, reload } = useAuth();
  return (
    <div className="mx-auto max-w-6xl px-4 py-12">
      <div className="max-w-2xl">
        <h1 className="text-4xl font-extrabold">Your charger could pay for itself</h1>
        <p className="mt-3 text-lg text-ink-soft">Most home chargers sit idle more than 90% of the time. Share yours with drivers nearby and earn when you’re not using it.</p>
        {user ? (
          <button className="btn-primary mt-6" onClick={async () => { await api.me.becomeHost(); await reload(); }}>Start hosting</button>
        ) : (
          <Link href="/signup?host=1" className="btn-primary mt-6">Start hosting</Link>
        )}
        <p className="mt-4 text-sm text-ink-soft">
          Have an OCPP smart charger? <Link href="/smart-chargers" className="font-semibold text-brand-700">Connect it for automatic, exact billing →</Link>
        </p>
      </div>
      <div className="mt-12"><EarningsCalculator /></div>
    </div>
  );
}

function Dashboard() {
  const { user } = useAuth();
  const [chargers, setChargers] = useState<HostCharger[]>([]);
  const [requests, setRequests] = useState<BookingListItem[]>([]);
  const [upcoming, setUpcoming] = useState<BookingListItem[]>([]);
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [error, setError] = useState<unknown>();

  const load = useCallback(() => {
    api.host.chargers().then(setChargers);
    api.host.bookings('requests').then(setRequests);
    api.host.bookings('upcoming').then(setUpcoming);
    api.host.wallet().then(setWallet).catch(() => undefined);
  }, []);
  useEffect(load, [load]);

  const act = (fn: () => Promise<unknown>) => async () => {
    setError(undefined);
    try {
      await fn();
      load();
    } catch (e) {
      setError(e);
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <PageTitle title={`Hi ${user?.firstName}`} subtitle="Your hosting at a glance." action={<Link href="/host/chargers/new" className="btn-primary">Add a charger</Link>} />

      {!user?.payoutsEnabled && (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4">
          <p className="text-sm text-amber-900"><b>Set up payouts</b> before your charger can go live: a quick ID check and your bank account.</p>
          <Link href="/host/wallet" className="btn-secondary">Set up payouts</Link>
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-4">
        <Stat label="Available to withdraw" value={formatGBP(wallet?.availablePence ?? 0)} />
        <Stat label="Pending (24h hold)" value={formatGBP(wallet?.pendingPence ?? 0)} />
        <Stat label="Paid out so far" value={formatGBP(wallet?.paidOutPence ?? 0)} />
        <Stat label="Live chargers" value={chargers.filter((c) => c.status === 'LIVE').length} />
      </div>

      <ErrorNote error={error} />

      <h2 className="mt-10 text-xl font-bold">Requests to answer</h2>
      {!requests.length ? (
        <p className="mt-2 text-sm text-ink-soft">No requests waiting.</p>
      ) : (
        <ul className="mt-3 space-y-3">
          {requests.map((b) => (
            <li key={b.id} className="card flex flex-wrap items-center justify-between gap-4 p-4">
              <div>
                <p className="font-semibold">{b.driver?.firstName} · {b.vehicle?.registration} {b.vehicle?.make ?? ''}</p>
                <p className="text-sm text-ink-soft">{b.charger.title} · {fmtSlot(b.start, b.end)} · est. {formatGBP(b.estimatePence)}</p>
              </div>
              <div className="flex gap-2">
                <button className="btn-primary" onClick={act(() => api.host.approve(b.id))}>Accept</button>
                <button className="btn-secondary" onClick={act(() => api.host.decline(b.id))}>Decline</button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <h2 className="mt-10 text-xl font-bold">Coming up</h2>
      {!upcoming.length ? (
        <p className="mt-2 text-sm text-ink-soft">Nothing booked yet.</p>
      ) : (
        <ul className="mt-3 space-y-3">
          {upcoming.map((b) => (
            <li key={b.id}>
              <Link href={`/account/bookings/${b.id}`} className="card flex items-center justify-between p-4 hover:ring-2 hover:ring-brand-200">
                <div>
                  <p className="font-semibold">{b.driver?.firstName} · {b.vehicle?.registration}</p>
                  <p className="text-sm text-ink-soft">{b.charger.title} · {fmtSlot(b.start, b.end)}</p>
                </div>
                <StatusBadge status={b.status} />
              </Link>
            </li>
          ))}
        </ul>
      )}

      <h2 className="mt-10 text-xl font-bold">Your chargers</h2>
      {!chargers.length ? (
        <div className="mt-3"><Empty title="No chargers yet"><Link href="/host/chargers/new" className="font-semibold text-brand-700">List your first charger</Link></Empty></div>
      ) : (
        <div className="mt-3 grid gap-4 md:grid-cols-2">
          {chargers.map((c) => (
            <Link key={c.id} href={`/host/chargers/${c.id}`} className="card flex gap-4 p-4 hover:ring-2 hover:ring-brand-200">
              <div className="h-20 w-24 shrink-0 overflow-hidden rounded-xl bg-brand-50">{c.photos[0] && <img src={c.photos[0]} alt="" className="h-full w-full object-cover" />}</div>
              <div>
                <p className="font-semibold">{c.title}</p>
                <p className="text-sm text-ink-soft">{c.town} · {priceLabel(c.pricing)}</p>
                <span className={`mt-1 inline-block rounded-full px-2 py-0.5 text-xs font-semibold ${c.status === 'LIVE' ? 'bg-brand-50 text-brand-800' : 'bg-slate-100 text-slate-600'}`}>{c.status}</span>
                {c.ocppId ? (
                  <span className="ml-1 mt-1 inline-block rounded-full bg-sky-50 px-2 py-0.5 text-xs font-semibold text-sky-800">⚡ Smart charger</span>
                ) : (
                  <span className="mt-1 block text-xs font-medium text-brand-700">Connect as a smart charger →</span>
                )}
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

export default function HostPage() {
  const { user, loading } = useAuth();
  if (loading) return <div className="p-10 text-center text-ink-faint">Loading…</div>;
  return user?.roles.includes('HOST') ? <Dashboard /> : <HostLanding />;
}
