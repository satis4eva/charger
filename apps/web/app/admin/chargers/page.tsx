'use client';

import { priceLabel } from '@charger/api-client';
import { useCallback, useEffect, useState } from 'react';
import { PageTitle } from '@/components/ui';
import { api } from '@/lib/api';

export default function AdminChargers() {
  const [status, setStatus] = useState('');
  const [q, setQ] = useState('');
  const [items, setItems] = useState<any[]>([]);
  const load = useCallback(() => api.admin.chargers(status || undefined, q || undefined).then(setItems), [status, q]);
  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);

  async function setTo(id: string, s: 'LIVE' | 'PAUSED' | 'SUSPENDED') {
    const note = s === 'LIVE' ? undefined : window.prompt('Message to the host (optional)') ?? undefined;
    await api.admin.setChargerStatus(id, s, note || undefined);
    load();
  }

  return (
    <>
      <PageTitle title="Chargers" />
      <div className="mb-4 flex gap-2">
        <input className="input max-w-xs" placeholder="Title, town or postcode" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="input w-auto" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All</option>
          {['DRAFT', 'LIVE', 'PAUSED', 'SUSPENDED'].map((s) => <option key={s}>{s}</option>)}
        </select>
      </div>
      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-brand-50 text-left text-xs uppercase text-ink-soft">
            <tr><th className="p-3">Charger</th><th>Host</th><th>Price</th><th>Rating</th><th>Status</th><th /></tr>
          </thead>
          <tbody className="divide-y divide-ink/5">
            {items.map((c) => (
              <tr key={c.id}>
                <td className="p-3">{c.title}<br /><span className="text-ink-faint">{c.town} {c.postcode} · {c.powerKw} kW</span></td>
                <td>{c.host.firstName} {c.host.lastName}<br /><span className="text-ink-faint">{c.host.email}</span></td>
                <td>{priceLabel(c.pricing)}</td>
                <td>{c.ratingAvg ? `${c.ratingAvg.toFixed(1)} (${c.ratingCount})` : '—'}</td>
                <td>{c.status}</td>
                <td className="space-x-2 whitespace-nowrap pr-3 text-right">
                  {c.status !== 'LIVE' && <button className="text-brand-700" onClick={() => setTo(c.id, 'LIVE')}>Approve</button>}
                  {c.status === 'LIVE' && <button className="text-red-700" onClick={() => setTo(c.id, 'SUSPENDED')}>Suspend</button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
