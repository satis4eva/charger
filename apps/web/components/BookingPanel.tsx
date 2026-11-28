'use client';

import { priceLabel, type ChargerDetail, type Quote, type Vehicle } from '@charger/api-client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { DAYS, formatGBP, toLocalInput } from '@/lib/format';
import { ErrorNote } from './ui';

function nextEvening() {
  const s = new Date();
  s.setHours(19, 0, 0, 0);
  if (s < new Date()) s.setDate(s.getDate() + 1);
  const e = new Date(s);
  e.setHours(e.getHours() + 3);
  return { start: toLocalInput(s), end: toLocalInput(e) };
}

export function BookingPanel({ charger }: { charger: ChargerDetail }) {
  const { user } = useAuth();
  const router = useRouter();
  const [{ start, end }, setTimes] = useState(nextEvening);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [vehicleId, setVehicleId] = useState('');
  const [quote, setQuote] = useState<Quote | null>(null);
  const [error, setError] = useState<unknown>();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const [regular, setRegular] = useState(false);
  const [days, setDays] = useState<number[]>([]);

  useEffect(() => {
    if (!user) return;
    api.me.vehicles().then((v) => {
      setVehicles(v);
      setVehicleId(v.find((x) => x.isDefault)?.id ?? v[0]?.id ?? '');
    });
  }, [user]);

  useEffect(() => {
    if (!user || !vehicleId || !start || !end) return;
    setError(undefined);
    const t = setTimeout(() => {
      api.bookings
        .quote({ chargerId: charger.id, vehicleId, start: new Date(start).toISOString(), end: new Date(end).toISOString() })
        .then(setQuote)
        .catch((e) => {
          setQuote(null);
          setError(e);
        });
    }, 300);
    return () => clearTimeout(t);
  }, [user, vehicleId, start, end, charger.id]);

  async function book() {
    setBusy(true);
    setError(undefined);
    try {
      if (regular) {
        const s = new Date(start);
        await api.bookings.createPlan({
          chargerId: charger.id,
          vehicleId,
          daysOfWeek: days,
          startTime: `${String(s.getHours()).padStart(2, '0')}:${String(s.getMinutes()).padStart(2, '0')}`,
          durationMinutes: Math.round((new Date(end).getTime() - s.getTime()) / 60000),
          activeFrom: s.toISOString(),
        });
        router.push('/account/bookings?plan=requested');
        return;
      }
      const b = await api.bookings.create({
        chargerId: charger.id,
        vehicleId,
        start: new Date(start).toISOString(),
        end: new Date(end).toISOString(),
        mode: charger.instantBook ? 'INSTANT' : 'DESTINATION',
        note: note || undefined,
      });
      router.push(`/account/bookings/${b.id}`);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card p-5">
      <p className="text-2xl font-extrabold text-brand-800">{priceLabel(charger.pricing)}</p>
      <p className="text-sm text-ink-soft">{charger.instantBook ? 'Instant Book — confirmed straight away' : 'The host confirms your request'}</p>

      {!user ? (
        <Link href={`/login?next=/chargers/${charger.id}`} className="btn-primary mt-5 w-full">Sign in to book</Link>
      ) : !vehicles.length ? (
        <Link href={`/account/vehicles?next=/chargers/${charger.id}`} className="btn-primary mt-5 w-full">Add your car to book</Link>
      ) : (
        <div className="mt-5 space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <label>
              <span className="label">From</span>
              <input type="datetime-local" className="input" value={start} step={900} onChange={(e) => setTimes({ start: e.target.value, end })} />
            </label>
            <label>
              <span className="label">Until</span>
              <input type="datetime-local" className="input" value={end} step={900} onChange={(e) => setTimes({ start, end: e.target.value })} />
            </label>
          </div>
          <label className="block">
            <span className="label">Car</span>
            <select className="input" value={vehicleId} onChange={(e) => setVehicleId(e.target.value)}>
              {vehicles.map((v) => <option key={v.id} value={v.id}>{v.registration} {v.make ? `· ${v.make} ${v.model ?? ''}` : ''}</option>)}
            </select>
          </label>

          {charger.modes.includes('NEIGHBOUR') && (
            <div className="rounded-xl border border-ink/10 p-3">
              <label className="flex items-center gap-2 text-sm font-medium">
                <input type="checkbox" checked={regular} onChange={(e) => setRegular(e.target.checked)} className="accent-brand-700" />
                Make this a regular weekly booking
              </label>
              {regular && (
                <div className="mt-2 flex flex-wrap gap-1">
                  {DAYS.map((d, i) => (
                    <button key={d} type="button" onClick={() => setDays(days.includes(i) ? days.filter((x) => x !== i) : [...days, i])} className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${days.includes(i) ? 'bg-brand-700 text-white' : 'bg-brand-50 text-brand-800'}`}>
                      {d}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {!regular && <textarea className="input" rows={2} placeholder="Message for the host (optional)" value={note} onChange={(e) => setNote(e.target.value)} />}

          {quote && (
            <dl className="space-y-1.5 rounded-xl bg-brand-50 p-3 text-sm">
              <div className="flex justify-between"><dt>Estimated charge (~{quote.estimateKwh} kWh)</dt><dd>{formatGBP(quote.estimatePence)}</dd></div>
              <div className="flex justify-between"><dt>Service fee</dt><dd>{formatGBP(quote.driverFeePence)}</dd></div>
              <div className="flex justify-between border-t border-brand-200 pt-1.5 font-semibold"><dt>Estimated total</dt><dd>{formatGBP(quote.totalPence)}</dd></div>
              <p className="pt-1 text-xs text-ink-soft">
                We hold {formatGBP(quote.holdPence)} on your card and only charge for what you use.
                {quote.effectivePencePerKwh ? ` That’s about ${quote.effectivePencePerKwh}p/kWh all-in.` : ''}
              </p>
            </dl>
          )}
          <ErrorNote error={error} />
          <button className="btn-primary w-full" disabled={busy || !quote || (regular && !days.length)} onClick={book}>
            {busy ? 'Booking…' : regular ? 'Request regular booking' : charger.instantBook ? 'Book now' : 'Request to book'}
          </button>
          <p className="text-center text-xs text-ink-faint">Free cancellation until 2 hours before the start.</p>
        </div>
      )}
    </div>
  );
}
