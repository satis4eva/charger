'use client';

import type { BookingDetail } from '@charger/api-client';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { Chat } from '@/components/Chat';
import { ReviewForm } from '@/components/ReviewForm';
import { ErrorNote, StatusBadge } from '@/components/ui';
import { api } from '@/lib/api';
import { RequireAuth } from '@/lib/auth';
import { fmtSlot, formatGBP } from '@/lib/format';

const DISPUTE_REASONS = [
  ['WRONG_AMOUNT', 'The amount is wrong'],
  ['CHARGER_FAULT', 'The charger didn’t work'],
  ['BLOCKED', 'The space was blocked'],
  ['NO_SHOW', 'The other person didn’t show'],
  ['OVERSTAY', 'The driver stayed too long'],
  ['DAMAGE', 'Something was damaged'],
  ['OTHER', 'Something else'],
] as const;

function Detail() {
  const { id } = useParams<{ id: string }>();
  const [b, setB] = useState<BookingDetail | null>(null);
  const [error, setError] = useState<unknown>();
  const [disputeOpen, setDisputeOpen] = useState(false);
  const [dispute, setDispute] = useState({ reason: 'WRONG_AMOUNT', description: '' });

  const load = useCallback(() => api.bookings.get(id).then(setB).catch(setError), [id]);
  useEffect(() => {
    load();
  }, [load]);

  const act = (fn: () => Promise<unknown>) => async () => {
    setError(undefined);
    try {
      await fn();
      await load();
    } catch (e) {
      setError(e);
    }
  };

  if (!b) return <div className="p-10 text-center text-ink-faint">{error ? <ErrorNote error={error} /> : 'Loading…'}</div>;
  const isHost = b.role === 'HOST';
  const split = b.payment?.split;
  const canCancel = ['REQUESTED', 'CONFIRMED'].includes(b.status);
  const lateCancel = b.status === 'CONFIRMED' && new Date(b.start).getTime() - Date.now() < 2 * 3_600_000;

  return (
    <div className="mx-auto grid max-w-5xl gap-6 px-4 py-10 lg:grid-cols-[1fr_360px]">
      <div className="space-y-6">
        <div className="card p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-sm text-ink-faint">Booking {b.ref}</p>
              <h1 className="text-2xl font-bold">{b.charger.title}</h1>
              <p className="text-ink-soft">{fmtSlot(b.start, b.end)}</p>
            </div>
            <StatusBadge status={b.status} />
          </div>

          {isHost && b.status === 'REQUESTED' && (
            <div className="mt-5 flex gap-2">
              <button className="btn-primary" onClick={act(() => api.host.approve(b.id))}>Accept</button>
              <button className="btn-secondary" onClick={act(() => api.host.decline(b.id))}>Decline</button>
            </div>
          )}

          <dl className="mt-6 grid gap-4 text-sm md:grid-cols-2">
            <div><dt className="text-ink-faint">{isHost ? 'Driver' : 'Host'}</dt><dd className="font-medium">{isHost ? b.driver.firstName : b.charger.host.firstName}</dd></div>
            <div><dt className="text-ink-faint">Car</dt><dd className="font-medium">{b.vehicle.registration} {b.vehicle.make ?? ''} {b.vehicle.model ?? ''}</dd></div>
            <div className="md:col-span-2"><dt className="text-ink-faint">Address</dt><dd className="font-medium">{b.charger.address ?? 'Shared once the host accepts'}</dd></div>
            {b.charger.accessNotes && <div className="md:col-span-2"><dt className="text-ink-faint">Access</dt><dd className="whitespace-pre-line">{b.charger.accessNotes}</dd></div>}
            {b.driverNote && <div className="md:col-span-2"><dt className="text-ink-faint">Note from driver</dt><dd>{b.driverNote}</dd></div>}
          </dl>
          {b.charger.address && !isHost && (
            <a className="btn-secondary mt-4" target="_blank" rel="noreferrer" href={`https://www.google.com/maps/dir/?api=1&destination=${b.charger.lat},${b.charger.lng}`}>Directions</a>
          )}
          {!isHost && ['CONFIRMED', 'CHECKED_IN', 'CHARGING'].includes(b.status) && (
            <p className="mt-4 rounded-xl bg-brand-50 p-3 text-sm text-brand-800">Open the Charger app when you arrive to check in, photograph your dashboard and start charging.</p>
          )}
        </div>

        {b.session?.startedAt && (
          <div className="card p-6">
            <h2 className="font-semibold">Charging session</h2>
            <div className="mt-4 grid gap-4 text-sm md:grid-cols-2">
              {[['Start', b.session.startPhotoUrl, b.session.startPercent, b.session.startedAt], ['End', b.session.endPhotoUrl, b.session.endPercent, b.session.endedAt]].map(([label, url, pct, at]) => (
                <div key={label as string}>
                  <p className="text-ink-faint">{label as string}{at ? ` · ${new Date(at as string).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}` : ''}</p>
                  {url ? <img src={url as string} alt={`${label} dashboard`} className="mt-1 h-32 w-full rounded-xl object-cover" /> : <div className="mt-1 h-32 rounded-xl bg-brand-50" />}
                  <p className="mt-1 font-medium">{pct != null ? `${pct}% battery` : '—'}</p>
                </div>
              ))}
            </div>
            {b.session.kwh != null && <p className="mt-4 font-semibold">{b.session.kwh} kWh delivered</p>}
          </div>
        )}

        {b.canReview && <ReviewForm bookingId={b.id} aboutHost={!isHost} onDone={load} />}

        {b.status === 'COMPLETED' && !b.dispute && (
          <div className="card p-6">
            {!disputeOpen ? (
              <button className="text-sm font-semibold text-red-700" onClick={() => setDisputeOpen(true)}>Something wrong? Raise a query</button>
            ) : (
              <div className="space-y-3">
                <h2 className="font-semibold">Raise a query</h2>
                <p className="text-sm text-ink-soft">Payment to the host is paused until our team decides — within 48 hours. Both dashboard photos are included automatically.</p>
                <select className="input" value={dispute.reason} onChange={(e) => setDispute({ ...dispute, reason: e.target.value })}>
                  {DISPUTE_REASONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select>
                <textarea className="input" rows={4} placeholder="What happened?" value={dispute.description} onChange={(e) => setDispute({ ...dispute, description: e.target.value })} />
                <button className="btn-danger" disabled={dispute.description.length < 10} onClick={act(() => api.bookings.dispute(b.id, dispute))}>Submit query</button>
              </div>
            )}
          </div>
        )}
        {b.dispute && (
          <div className="card border border-red-100 p-6">
            <h2 className="font-semibold">Query: {b.dispute.status === 'RESOLVED' ? 'resolved' : 'being reviewed'}</h2>
            {b.dispute.resolution && <p className="mt-2 text-sm">{b.dispute.resolution}</p>}
          </div>
        )}
        <ErrorNote error={error} />
      </div>

      <aside className="space-y-6">
        <div className="card p-5 text-sm">
          <h2 className="mb-3 font-semibold">Payment</h2>
          {split ? (
            <dl className="space-y-1.5">
              <div className="flex justify-between"><dt>Charging</dt><dd>{formatGBP(split.chargePence)}</dd></div>
              {isHost ? (
                <>
                  <div className="flex justify-between"><dt>Charger fee (incl. VAT)</dt><dd>−{formatGBP(split.hostCommissionNetPence + split.hostCommissionVatPence)}</dd></div>
                  <div className="flex justify-between border-t border-ink/10 pt-1.5 font-semibold"><dt>You earn</dt><dd>{formatGBP(split.hostNetPence)}</dd></div>
                </>
              ) : (
                <>
                  <div className="flex justify-between"><dt>Service fee</dt><dd>{formatGBP(split.driverFeeNetPence + split.driverFeeVatPence)}</dd></div>
                  <div className="flex justify-between border-t border-ink/10 pt-1.5 font-semibold"><dt>You paid</dt><dd>{formatGBP(split.driverTotalPence)}</dd></div>
                </>
              )}
              {b.payment!.refundedPence > 0 && <div className="flex justify-between text-brand-700"><dt>Refunded</dt><dd>{formatGBP(b.payment!.refundedPence)}</dd></div>}
            </dl>
          ) : (
            <p className="text-ink-soft">Estimate {formatGBP(b.estimatePence)}. {b.payment?.status === 'AUTHORISED' && !isHost ? `${formatGBP(b.holdPence)} held on your card — you only pay for what you use.` : ''}</p>
          )}
        </div>

        {canCancel && (
          <div className="card p-5 text-sm">
            <p className="text-ink-soft">{lateCancel && !isHost ? 'Cancelling now costs 50% of the estimate.' : 'Free to cancel until 2 hours before the start.'}</p>
            <button className="btn-danger mt-3 w-full" onClick={act(() => (window.confirm('Cancel this booking?') ? api.bookings.cancel(b.id) : Promise.resolve()))}>Cancel booking</button>
          </div>
        )}

        {!['DECLINED', 'EXPIRED'].includes(b.status) && <Chat bookingId={b.id} meIsHost={isHost} />}
      </aside>
    </div>
  );
}

export default function BookingPage() {
  return <RequireAuth><Detail /></RequireAuth>;
}
