'use client';

import type { BookingListItem } from '@charger/api-client';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { Empty, PageTitle, StatusBadge } from '@/components/ui';
import { api } from '@/lib/api';
import { RequireAuth } from '@/lib/auth';
import { fmtSlot, formatGBP } from '@/lib/format';

function BookingsInner() {
  const [scope, setScope] = useState<'upcoming' | 'past'>('upcoming');
  const [items, setItems] = useState<BookingListItem[] | null>(null);
  const planRequested = useSearchParams().get('plan') === 'requested';

  useEffect(() => {
    setItems(null);
    api.bookings.list(scope).then(setItems);
  }, [scope]);

  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <PageTitle title="My bookings" action={<Link href="/find" className="btn-primary">Find a charger</Link>} />
      {planRequested && <p className="mb-4 rounded-xl bg-brand-50 p-3 text-sm text-brand-800">Regular booking requested. We’ll tell you when the host accepts.</p>}
      <div className="mb-4 inline-flex rounded-xl bg-white p-1 text-sm font-semibold shadow-card">
        {(['upcoming', 'past'] as const).map((s) => (
          <button key={s} onClick={() => setScope(s)} className={`rounded-lg px-4 py-1.5 capitalize ${scope === s ? 'bg-brand-700 text-white' : 'text-ink-soft'}`}>{s}</button>
        ))}
      </div>
      {!items ? (
        <p className="text-ink-faint">Loading…</p>
      ) : !items.length ? (
        <Empty title={scope === 'upcoming' ? 'No upcoming bookings' : 'No past bookings'}>Find a charger near home or where you’re heading.</Empty>
      ) : (
        <ul className="space-y-3">
          {items.map((b) => (
            <li key={b.id}>
              <Link href={`/account/bookings/${b.id}`} className="card flex items-center gap-4 p-4 hover:ring-2 hover:ring-brand-200">
                <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-brand-50">{b.charger.photos?.[0] && <img src={b.charger.photos[0]} alt="" className="h-full w-full object-cover" />}</div>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{b.charger.title}</p>
                  <p className="text-sm text-ink-soft">{fmtSlot(b.start, b.end)} · {b.ref}</p>
                  <p className="text-sm text-ink-soft">{b.session?.chargePence != null ? `${b.session.kwh} kWh · ${formatGBP(b.session.chargePence)}` : `Est. ${formatGBP(b.estimatePence)}`}</p>
                </div>
                <StatusBadge status={b.status} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function BookingsPage() {
  return <RequireAuth><Suspense><BookingsInner /></Suspense></RequireAuth>;
}
