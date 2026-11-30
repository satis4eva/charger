'use client';

import type { SmartChargerStatus } from '@charger/api-client';
import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/api';

function Copy({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div>
      <p className="text-xs font-medium text-ink-soft">{label}</p>
      <div className="mt-1 flex gap-2">
        <code className="min-w-0 flex-1 truncate rounded-lg bg-brand-50 px-3 py-2 text-sm">{value}</code>
        <button
          type="button"
          className="btn-secondary px-3 py-1.5 text-sm"
          onClick={() => {
            navigator.clipboard?.writeText(value);
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          }}
        >
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
    </div>
  );
}

/** Host card: connect a smart charger over OCPP so sessions are metered and started remotely. */
export function SmartCharger({ chargerId }: { chargerId: string }) {
  const [s, setS] = useState<SmartChargerStatus>();
  const [password, setPassword] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const load = useCallback(() => {
    api.host.smartStatus(chargerId).then(setS).catch(() => undefined);
  }, [chargerId]);
  useEffect(() => {
    load();
    const t = setInterval(load, 10_000);
    return () => clearInterval(t);
  }, [load]);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(undefined);
    try {
      await fn();
      load();
    } catch (e) {
      setError((e as { message?: string }).message ?? 'Something went wrong.');
    } finally {
      setBusy(false);
    }
  };
  const connect = () => run(async () => setPassword((await api.host.connectSmart(chargerId)).password));

  return (
    <section className="card p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">Smart charger connection</h2>
          <p className="mt-1 max-w-xl text-sm text-ink-soft">
            Connect a charger that supports OCPP (many Wallbox, Easee, Alfen and business chargers do). EVShare then reads the exact kWh from the charger, starts and stops each booking for you, and drivers don’t need dashboard photos.
          </p>
        </div>
        {s?.enabled && (
          <span className={`rounded-full px-3 py-1 text-xs font-semibold ${s.connected ? 'bg-brand-50 text-brand-800' : 'bg-amber-50 text-amber-800'}`}>
            {s.connected ? '● Connected' : s.lastSeenAt ? '○ Offline' : '○ Waiting for charger'}
          </span>
        )}
      </div>

      {!s ? null : !s.enabled ? (
        <button className="btn-primary mt-4" disabled={busy} onClick={connect}>{busy ? 'Setting up…' : 'Connect my charger'}</button>
      ) : (
        <div className="mt-5 space-y-4">
          {s.connected && (
            <div className="grid gap-3 rounded-xl bg-brand-50 p-4 text-sm sm:grid-cols-3">
              <div><p className="text-brand-700">Charger</p><p className="font-semibold text-brand-900">{[s.vendor, s.model].filter(Boolean).join(' ') || 'Connected'}</p></div>
              <div><p className="text-brand-700">Status</p><p className="font-semibold text-brand-900">{s.status ?? 'Available'}</p></div>
              <div>
                <p className="text-brand-700">Now</p>
                <p className="font-semibold text-brand-900">{s.charging ? `Charging · ${s.charging.kwh} kWh${s.charging.powerKw ? ` at ${s.charging.powerKw} kW` : ''}` : 'Not charging'}</p>
              </div>
            </div>
          )}
          <div className="grid gap-3 md:grid-cols-2">
            <Copy label="OCPP server (central system) URL" value={s.url} />
            <Copy label="Charge point ID (identity)" value={s.identity} />
          </div>
          {password ? (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
              <Copy label="Password (authorisation key): copy it now, it won’t be shown again" value={password} />
            </div>
          ) : (
            <p className="text-sm text-ink-soft">
              Lost the password? <button className="font-semibold text-brand-700 underline" disabled={busy} onClick={connect}>Make a new one</button> (the charger will need the new one).
            </p>
          )}
          {!s.connected && (
            <ol className="list-decimal space-y-1 pl-5 text-sm text-ink-soft">
              <li>Open your charger’s app or installer settings and find “OCPP”, “Backend” or “Central system”.</li>
              <li>Choose OCPP 1.6 (JSON), paste the URL and charge point ID above, and use HTTP Basic authentication with the password.</li>
              <li>Save and restart the charger. This page shows “Connected” within a minute.</li>
            </ol>
          )}
          <p className="text-xs text-ink-faint">Your own charging still works as normal: only sessions during a booking are billed.</p>
          <button className="text-sm font-medium text-red-700 underline" disabled={busy} onClick={() => run(async () => { await api.host.disconnectSmart(chargerId); setPassword(undefined); })}>Disconnect smart charger</button>
        </div>
      )}
      {error && <p className="mt-3 text-sm text-red-700">{error}</p>}
    </section>
  );
}
