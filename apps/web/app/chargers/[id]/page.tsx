import { CONNECTOR_LABEL, priceLabel } from '@charger/api-client';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { BookingPanel } from '@/components/BookingPanel';
import { Stars } from '@/components/ui';
import { DAYS } from '@/lib/format';
import { fetchCharger } from '@/lib/server-api';

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const c = await fetchCharger((await params).id);
  if (!c) return { title: 'Charger not found' };
  return { title: `${c.title} — ${c.town}`, description: `${c.powerKw} kW home EV charger in ${c.town}. ${priceLabel(c.pricing)}. Book on Charger.` };
}

export default async function ChargerPage({ params }: { params: Promise<{ id: string }> }) {
  const c = await fetchCharger((await params).id);
  if (!c) notFound();

  const byDay = DAYS.map((d, i) => ({ d, windows: c.availability.filter((a) => a.dayOfWeek === i).map((a) => `${a.start}–${a.end}`) }));

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <div className="grid gap-2 overflow-hidden rounded-2xl md:grid-cols-[2fr_1fr]">
        <div className="aspect-[16/10] bg-brand-50">{c.photos[0] && <img src={c.photos[0]} alt={c.title} className="h-full w-full object-cover" />}</div>
        <div className="hidden grid-rows-2 gap-2 md:grid">
          {[1, 2].map((i) => (
            <div key={i} className="bg-brand-50">{c.photos[i] && <img src={c.photos[i]} alt="" className="h-full w-full object-cover" />}</div>
          ))}
        </div>
      </div>

      <div className="mt-8 grid gap-10 lg:grid-cols-[1fr_380px]">
        <div>
          <h1 className="text-3xl font-bold">{c.title}</h1>
          <p className="mt-1 text-ink-soft">
            {c.town} {c.postcodeArea} · <Stars value={c.ratingAvg} count={c.ratingCount} />
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <span className="chip">{c.powerKw} kW</span>
            <span className="chip">{CONNECTOR_LABEL[c.connector]}</span>
            {c.instantBook && <span className="chip">⚡ Instant Book</span>}
            {c.allowUnattended && <span className="chip">Host doesn’t need to be home</span>}
            {c.energySource && <span className="chip">🌱 {c.energySource}</span>}
          </div>

          {c.host && (
            <div className="card mt-6 flex items-center gap-4 p-4">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-brand-100 text-lg font-bold text-brand-800">{c.host.firstName[0]}</div>
              <div>
                <p className="font-semibold">Hosted by {c.host.firstName}</p>
                <Stars value={c.host.ratingAvg} count={c.host.ratingCount} />
              </div>
            </div>
          )}

          {c.description && <p className="mt-6 whitespace-pre-line leading-relaxed">{c.description}</p>}

          <div className="mt-8 grid gap-6 md:grid-cols-2">
            {c.parkingNotes && (
              <div>
                <h2 className="font-semibold">Parking</h2>
                <p className="mt-1 text-sm text-ink-soft">{c.parkingNotes}</p>
              </div>
            )}
            {c.houseRules && (
              <div>
                <h2 className="font-semibold">House rules</h2>
                <p className="mt-1 text-sm text-ink-soft">{c.houseRules}</p>
              </div>
            )}
            <div>
              <h2 className="font-semibold">When it’s available</h2>
              <ul className="mt-1 space-y-0.5 text-sm text-ink-soft">
                {byDay.map(({ d, windows }) => (
                  <li key={d}><span className="inline-block w-10 font-medium text-ink">{d}</span>{windows.length ? windows.join(', ') : 'Not available'}</li>
                ))}
              </ul>
            </div>
            <div>
              <h2 className="font-semibold">Pricing</h2>
              <p className="mt-1 text-sm text-ink-soft">
                {priceLabel(c.pricing)}
                {c.pricing?.minFeePence ? ` · £${(c.pricing.minFeePence / 100).toFixed(2)} minimum` : ''}
                {c.pricing?.idleFeePencePerHour ? ` · £${(c.pricing.idleFeePencePerHour / 100).toFixed(2)}/hour if you overstay` : ''}
                {c.pricing?.peak ? ` · ${c.pricing.peak.pricePence}p ${c.pricing.peak.start}–${c.pricing.peak.end}` : ''}
              </p>
              <p className="mt-1 text-xs text-ink-faint">The exact address and access details are shared once your booking is confirmed.</p>
            </div>
          </div>

          <h2 className="mt-10 text-xl font-bold">Reviews</h2>
          {c.reviews.length ? (
            <ul className="mt-4 space-y-4">
              {c.reviews.map((r) => (
                <li key={r.id} className="card p-4">
                  <div className="flex items-center justify-between">
                    <p className="font-semibold">{r.author.firstName}</p>
                    <span className="text-spark">{'★'.repeat(r.stars)}<span className="text-ink/15">{'★'.repeat(5 - r.stars)}</span></span>
                  </div>
                  {r.tags.length > 0 && <div className="mt-2 flex flex-wrap gap-1">{r.tags.map((t) => <span key={t} className="chip">{t}</span>)}</div>}
                  {r.text && <p className="mt-2 text-sm">{r.text}</p>}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-ink-soft">No reviews yet.</p>
          )}
        </div>

        <aside className="lg:sticky lg:top-24 lg:self-start">
          <BookingPanel charger={c} />
        </aside>
      </div>
    </div>
  );
}
