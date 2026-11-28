'use client';

import { useEffect, useState } from 'react';
import { PageTitle, Stat } from '@/components/ui';
import { api } from '@/lib/api';
import { formatGBP } from '@/lib/format';

interface Stats {
  users: number;
  hosts: number;
  liveChargers: number;
  bookings: number;
  completed: number;
  completionRate: number | null;
  platformRevenuePence: number;
  grossPence: number;
  openDisputes: number;
  byDay: Array<{ day: string; bookings: number; kwh: number }>;
}

export default function AdminHome() {
  const [days, setDays] = useState(30);
  const [s, setS] = useState<Stats | null>(null);
  useEffect(() => {
    api.admin.stats(days).then(setS);
  }, [days]);
  const max = Math.max(1, ...(s?.byDay.map((d) => d.bookings) ?? [1]));

  return (
    <>
      <PageTitle
        title="Overview"
        action={
          <select className="input w-auto" value={days} onChange={(e) => setDays(Number(e.target.value))}>
            {[7, 30, 90, 365].map((d) => <option key={d} value={d}>Last {d} days</option>)}
          </select>
        }
      />
      {!s ? (
        <p className="text-ink-faint">Loading…</p>
      ) : (
        <>
          <div className="grid gap-4 md:grid-cols-4">
            <Stat label="Platform revenue (ex VAT)" value={formatGBP(s.platformRevenuePence)} />
            <Stat label="Paid by drivers" value={formatGBP(s.grossPence)} />
            <Stat label="Bookings" value={s.bookings} hint={s.completionRate !== null ? `${Math.round(s.completionRate * 100)}% completed` : undefined} />
            <Stat label="Open queries" value={s.openDisputes} />
            <Stat label="Users" value={s.users} />
            <Stat label="Hosts" value={s.hosts} />
            <Stat label="Live chargers" value={s.liveChargers} />
            <Stat label="Completed sessions" value={s.completed} />
          </div>
          <div className="card mt-6 p-6">
            <h2 className="font-semibold">Bookings per day</h2>
            <div className="mt-4 flex h-48 items-end gap-1">
              {s.byDay.map((d) => (
                <div key={d.day} className="flex-1 rounded-t bg-brand-500" style={{ height: `${(d.bookings / max) * 100}%`, minHeight: 2 }} title={`${new Date(d.day).toLocaleDateString('en-GB')}: ${d.bookings} bookings, ${d.kwh.toFixed(0)} kWh`} />
              ))}
            </div>
          </div>
        </>
      )}
    </>
  );
}
