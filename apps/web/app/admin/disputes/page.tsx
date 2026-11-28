'use client';

import { useCallback, useEffect, useState } from 'react';
import { Empty, ErrorNote, PageTitle } from '@/components/ui';
import { api } from '@/lib/api';
import { fmtSlot, formatGBP } from '@/lib/format';

export default function DisputesPage() {
  const [items, setItems] = useState<any[] | null>(null);
  const [open, setOpen] = useState<string>();
  const [form, setForm] = useState({ resolution: '', refund: '' });
  const [error, setError] = useState<unknown>();
  const load = useCallback(() => api.admin.disputes().then(setItems), []);
  useEffect(() => {
    load();
  }, [load]);

  return (
    <>
      <PageTitle title="Queries" subtitle="Decide within 48 hours. The host’s payment is paused until then." />
      <ErrorNote error={error} />
      {!items ? (
        <p className="text-ink-faint">Loading…</p>
      ) : !items.length ? (
        <Empty title="No open queries" />
      ) : (
        <ul className="space-y-4">
          {items.map((d) => {
            const s = d.booking.session;
            const paid = d.booking.payment?.capturedPence ?? 0;
            return (
              <li key={d.id} className="card p-5">
                <div className="flex flex-wrap justify-between gap-2">
                  <div>
                    <p className="font-semibold">{d.booking.ref} · {d.reason.replace('_', ' ').toLowerCase()}</p>
                    <p className="text-sm text-ink-soft">{d.booking.charger.title} · {fmtSlot(d.booking.start, d.booking.end)} · raised by {d.raisedBy.firstName} {d.raisedBy.lastName} · {new Date(d.createdAt).toLocaleString('en-GB')}</p>
                  </div>
                  <span className="text-sm font-semibold">Paid {formatGBP(paid)}</span>
                </div>
                <p className="mt-3 text-sm">{d.description}</p>
                {s && (
                  <p className="mt-2 text-sm text-ink-soft">
                    Battery {s.startPercent ?? '?'}% → {s.endPercent ?? '?'}% · {s.kwh ?? '?'} kWh · {s.startedAt && new Date(s.startedAt).toLocaleTimeString('en-GB')}–{s.endedAt && new Date(s.endedAt).toLocaleTimeString('en-GB')}
                  </p>
                )}
                <div className="mt-3 flex gap-2">
                  {d.evidence.map((u: string) => <a key={u} href={u} target="_blank" rel="noreferrer"><img src={u} alt="Evidence" className="h-20 w-28 rounded-lg object-cover" /></a>)}
                </div>
                {open !== d.id ? (
                  <button className="btn-secondary mt-4" onClick={() => { setOpen(d.id); setForm({ resolution: '', refund: '' }); }}>Decide</button>
                ) : (
                  <div className="mt-4 space-y-2">
                    <textarea className="input" rows={3} placeholder="Decision (shared with both people)" value={form.resolution} onChange={(e) => setForm({ ...form, resolution: e.target.value })} />
                    <div className="flex items-center gap-2">
                      <span className="text-sm">Refund to driver £</span>
                      <input className="input w-28" inputMode="decimal" placeholder="0.00" value={form.refund} onChange={(e) => setForm({ ...form, refund: e.target.value })} />
                      <button className="btn-primary" disabled={form.resolution.length < 5} onClick={async () => {
                        setError(undefined);
                        try {
                          await api.admin.resolveDispute(d.id, form.resolution, Math.round(Number(form.refund || 0) * 100));
                          setOpen(undefined);
                          load();
                        } catch (e) {
                          setError(e);
                        }
                      }}>Resolve</button>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
