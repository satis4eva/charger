import type { BookingStatus } from '@charger/core';
import { BOOKING_STATUS_LABEL } from '@charger/api-client';
import clsx from 'clsx';
import type { ReactNode } from 'react';
import { PhoneVerify } from './PhoneVerify';

const STATUS_STYLE: Record<BookingStatus, string> = {
  REQUESTED: 'bg-amber-50 text-amber-800',
  CONFIRMED: 'bg-brand-50 text-brand-800',
  CHECKED_IN: 'bg-brand-50 text-brand-800',
  CHARGING: 'bg-sky-50 text-sky-800',
  COMPLETED: 'bg-slate-100 text-slate-700',
  SETTLED: 'bg-slate-100 text-slate-700',
  DISPUTED: 'bg-red-50 text-red-700',
  DECLINED: 'bg-slate-100 text-slate-500',
  EXPIRED: 'bg-slate-100 text-slate-500',
  CANCELLED: 'bg-slate-100 text-slate-500',
};

export function StatusBadge({ status }: { status: BookingStatus }) {
  return <span className={clsx('rounded-full px-2.5 py-1 text-xs font-semibold', STATUS_STYLE[status])}>{BOOKING_STATUS_LABEL[status]}</span>;
}

export function Stars({ value, count }: { value: number | null; count?: number }) {
  if (!value) return <span className="text-xs text-ink-faint">New</span>;
  return (
    <span className="inline-flex items-center gap-1 text-sm">
      <span className="text-spark">★</span>
      <span className="font-semibold">{value.toFixed(1)}</span>
      {count !== undefined && <span className="text-ink-faint">({count})</span>}
    </span>
  );
}

export function ErrorNote({ error }: { error: unknown }) {
  if (!error) return null;
  const e = error as { message?: string; details?: { missing?: string[]; errors?: Array<{ field: string; message: string }> } };
  return (
    <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800" role="alert">
      <p className="font-medium">{e.message ?? 'Something went wrong.'}</p>
      {e.details?.missing && (
        <ul className="mt-1 list-disc pl-5">{e.details.missing.map((m) => <li key={m}>{m}</li>)}</ul>
      )}
      {e.details?.missing?.some((m) => /phone/i.test(m)) && (
        <div className="mt-3 rounded-lg bg-white p-3 text-ink">
          <PhoneVerify />
        </div>
      )}
      {e.details?.errors && (
        <ul className="mt-1 list-disc pl-5">{e.details.errors.map((m) => <li key={m.field}>{m.field}: {m.message}</li>)}</ul>
      )}
    </div>
  );
}

export function PageTitle({ title, subtitle, action }: { title: string; subtitle?: string; action?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl font-bold md:text-3xl">{title}</h1>
        {subtitle && <p className="mt-1 text-ink-soft">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="card p-10 text-center">
      <p className="font-semibold">{title}</p>
      {children && <div className="mt-2 text-sm text-ink-soft">{children}</div>}
    </div>
  );
}

export function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: string }) {
  return (
    <div className="card p-5">
      <p className="text-sm text-ink-soft">{label}</p>
      <p className="mt-1 text-2xl font-bold">{value}</p>
      {hint && <p className="mt-1 text-xs text-ink-faint">{hint}</p>}
    </div>
  );
}
