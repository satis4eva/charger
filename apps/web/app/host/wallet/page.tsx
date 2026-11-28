'use client';

import type { Wallet } from '@charger/api-client';
import { MIN_WITHDRAWAL_PENCE } from '@charger/core';
import { useCallback, useEffect, useState } from 'react';
import { ErrorNote, PageTitle, Stat } from '@/components/ui';
import { api } from '@/lib/api';
import { RequireAuth, useAuth } from '@/lib/auth';
import { formatGBP } from '@/lib/format';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function WalletInner() {
  const { user, reload } = useAuth();
  const [w, setW] = useState<Wallet | null>(null);
  const [earnings, setEarnings] = useState<Array<{ month: number; pence: number }>>([]);
  const [status, setStatus] = useState<{ kyc: string; payoutsEnabled: boolean; requirements: string[] } | null>(null);
  const [error, setError] = useState<unknown>();
  const [msg, setMsg] = useState<string>();

  const load = useCallback(() => {
    api.host.wallet().then(setW);
    api.host.earnings().then(setEarnings);
    api.host.payoutStatus().then(setStatus).catch(() => undefined);
  }, []);
  useEffect(load, [load]);

  const max = Math.max(1, ...earnings.map((e) => e.pence));
  const yearTotal = earnings.reduce((a, e) => a + e.pence, 0);

  return (
    <div className="mx-auto max-w-4xl px-4 py-10">
      <PageTitle title="Earnings" subtitle="Earnings become available 24 hours after each session." />
      <ErrorNote error={error} />
      {msg && <p className="mb-4 rounded-xl bg-brand-50 p-3 text-sm text-brand-800">{msg}</p>}

      {!status?.payoutsEnabled && (
        <div className="card mb-6 p-6">
          <h2 className="font-semibold">Set up payouts</h2>
          <p className="mt-1 text-sm text-ink-soft">A quick ID check and your bank details. You need this before your charger goes live — so you’re never stuck waiting to get paid.</p>
          {status?.requirements?.length ? <ul className="mt-2 list-disc pl-5 text-sm">{status.requirements.map((r) => <li key={r}>{r}</li>)}</ul> : null}
          <button
            className="btn-primary mt-4"
            onClick={async () => {
              try {
                const r = await api.host.startPayouts();
                if (r.onboardingUrl) window.location.href = r.onboardingUrl;
                else {
                  setStatus(r);
                  await reload();
                }
              } catch (e) {
                setError(e);
              }
            }}
          >
            {user?.kycStatus === 'PENDING' ? 'Continue set-up' : 'Start'}
          </button>
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-3">
        <Stat label="Available" value={formatGBP(w?.availablePence ?? 0)} />
        <Stat label="Pending" value={formatGBP(w?.pendingPence ?? 0)} hint="Released 24h after each session" />
        <Stat label="Paid out" value={formatGBP(w?.paidOutPence ?? 0)} />
      </div>

      <div className="card mt-6 flex flex-wrap items-center justify-between gap-4 p-6">
        <div>
          <p className="font-semibold">Withdraw to your bank</p>
          <p className="text-sm text-ink-soft">Minimum {formatGBP(MIN_WITHDRAWAL_PENCE)}. Usually arrives the same day by Faster Payments.</p>
          <label className="mt-2 flex items-center gap-2 text-sm">
            <input type="checkbox" className="accent-brand-700" checked={!!user?.autoPayout} onChange={async (e) => { await api.me.update({ autoPayout: e.target.checked }); reload(); }} />
            Pay me automatically every Monday
          </label>
        </div>
        <button
          className="btn-primary"
          disabled={!w || w.availablePence < MIN_WITHDRAWAL_PENCE || !status?.payoutsEnabled}
          onClick={async () => {
            setError(undefined);
            try {
              await api.host.withdraw();
              setMsg('Payout on its way.');
              load();
            } catch (e) {
              setError(e);
            }
          }}
        >
          Withdraw {formatGBP(w?.availablePence ?? 0)}
        </button>
      </div>

      <div className="card mt-6 p-6">
        <div className="flex items-end justify-between">
          <h2 className="font-semibold">This year</h2>
          <p className="text-sm text-ink-soft">{formatGBP(yearTotal)} earned</p>
        </div>
        <div className="mt-4 flex h-40 items-end gap-2">
          {MONTHS.map((m, i) => {
            const v = earnings.find((e) => e.month === i + 1)?.pence ?? 0;
            return (
              <div key={m} className="flex flex-1 flex-col items-center gap-1">
                <div className="w-full rounded-t-md bg-brand-500" style={{ height: `${(v / max) * 100}%`, minHeight: v ? 4 : 0 }} title={formatGBP(v)} />
                <span className="text-[10px] text-ink-faint">{m}</span>
              </div>
            );
          })}
        </div>
        <p className="mt-3 text-xs text-ink-faint">Download a yearly statement for your tax return from the app. Up to £1,000 of trading income a year may be tax-free.</p>
      </div>

      <div className="card mt-6 p-6">
        <h2 className="font-semibold">Payouts</h2>
        <ul className="mt-3 divide-y divide-ink/5 text-sm">
          {w?.payouts.length ? (
            w.payouts.map((p) => (
              <li key={p.id} className="flex justify-between py-2">
                <span>{new Date(p.createdAt).toLocaleDateString('en-GB')}</span>
                <span className="text-ink-soft">{p.status}</span>
                <span className="font-medium">{formatGBP(p.amountPence)}</span>
              </li>
            ))
          ) : (
            <li className="py-2 text-ink-soft">No payouts yet.</li>
          )}
        </ul>
      </div>
    </div>
  );
}

export default function WalletPage() {
  return <RequireAuth role="HOST"><WalletInner /></RequireAuth>;
}
