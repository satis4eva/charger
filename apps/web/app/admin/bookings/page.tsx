'use client';

import { BOOKING_STATUSES, type BookingStatus } from '@charger/core';
import { useEffect, useState } from 'react';
import { PageTitle, StatusBadge } from '@/components/ui';
import { api } from '@/lib/api';
import { fmtSlot, formatGBP } from '@/lib/format';

export default function AdminBookings() {
  const [status, setStatus] = useState('');
  const [q, setQ] = useState('');
  const [items, setItems] = useState<any[]>([]);
  useEffect(() => {
    const t = setTimeout(() => api.admin.bookings(status || undefined, q || undefined).then(setItems), 250);
    return () => clearTimeout(t);
  }, [status, q]);

  return (
    <>
      <PageTitle title="Bookings" />
      <div className="mb-4 flex gap-2">
        <input className="input max-w-xs" placeholder="Booking ref (CHG-…)" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="input w-auto" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All statuses</option>
          {BOOKING_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
      </div>
      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-brand-50 text-left text-xs uppercase text-ink-soft">
            <tr><th className="p-3">Ref</th><th>Charger</th><th>Driver</th><th>When</th><th>kWh</th><th>Paid</th><th>Status</th></tr>
          </thead>
          <tbody className="divide-y divide-ink/5">
            {items.map((b) => (
              <tr key={b.id}>
                <td className="p-3 font-mono">{b.ref}</td>
                <td>{b.charger.title}<br /><span className="text-ink-faint">{b.charger.town}</span></td>
                <td>{b.driver.firstName} {b.driver.lastName}</td>
                <td>{fmtSlot(b.start, b.end)}</td>
                <td>{b.session?.kwh ?? '—'}</td>
                <td>{b.payment?.capturedPence ? formatGBP(b.payment.capturedPence) : '—'}</td>
                <td><StatusBadge status={b.status as BookingStatus} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
