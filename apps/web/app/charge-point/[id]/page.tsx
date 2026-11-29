import { CONNECTOR_LABEL, priceLabel, speedLabel, type PublicChargerDetail } from '@charger/api-client';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PublicChargerListItem } from '@/components/PublicChargerListItem';
import { fetchPublic, searchNear } from '@/lib/server-api';

export const revalidate = 3600;

const load = (id: string) => fetchPublic<PublicChargerDetail>(`/${encodeURIComponent(id)}`);

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const c = await load((await params).id);
  if (!c) return { title: 'Charge point not found' };
  const where = [c.town, c.postcode].filter(Boolean).join(' ');
  return {
    title: `${c.name}${where ? `, ${where}` : ''} — EV charge point`,
    description: `${speedLabel(c.maxPowerKw)} public EV charger${c.operator ? ` run by ${c.operator}` : ''}${where ? ` in ${where}` : ''}. Connectors, cost and directions.`,
    alternates: { canonical: `/charge-point/${c.id}` },
  };
}

export default async function ChargePointPage({ params }: { params: Promise<{ id: string }> }) {
  const c = await load((await params).id);
  if (!c) notFound();
  const neighbours = (await searchNear(c.lat, c.lng, 3000)).slice(0, 3);
  const directions = `https://www.google.com/maps/dir/?api=1&destination=${c.lat},${c.lng}`;

  return (
    <div className="mx-auto max-w-4xl px-4 py-10">
      <nav className="text-sm text-ink-faint">
        <Link href="/public-charging" className="hover:text-ink">UK charge points</Link>
        {c.regionSlug && c.region && c.regionSlug !== 'other' && <> › <Link href={`/public-charging/${c.regionSlug}`} className="hover:text-ink">{c.region}</Link></>}
        {c.areaSlug && c.area && <> › <Link href={`/ev-charging/${c.areaSlug}`} className="hover:text-ink">{c.area}</Link></>}
      </nav>
      <div className="mt-3 flex flex-wrap items-start justify-between gap-4">
        <div>
          <span className="rounded-full bg-sky-50 px-2.5 py-1 text-xs font-semibold text-sky-800">Public charge point</span>
          <h1 className="mt-2 text-3xl font-extrabold">{c.name}</h1>
          <p className="mt-1 text-ink-soft">{[c.address, c.town, c.postcode].filter(Boolean).join(', ')}</p>
        </div>
        <div className="flex gap-2">
          <a href={directions} target="_blank" rel="noopener noreferrer" className="btn-primary">Directions</a>
          <Link href={`/find?lat=${c.lat}&lng=${c.lng}`} className="btn-secondary">View on map</Link>
        </div>
      </div>

      {!c.operational && <p className="mt-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">This charge point is reported as not working{c.status ? ` (${c.status})` : ''}.</p>}

      <div className="mt-8 grid gap-6 md:grid-cols-[1fr_280px]">
        <div className="space-y-6">
          <section className="card p-5">
            <h2 className="font-semibold">Connectors</h2>
            {c.connections.length ? (
              <table className="mt-3 w-full text-sm">
                <thead className="text-left text-ink-faint"><tr><th className="pb-2 font-medium">Type</th><th className="pb-2 font-medium">Power</th><th className="pb-2 font-medium">Count</th></tr></thead>
                <tbody>
                  {c.connections.map((k, i) => (
                    <tr key={i} className="border-t border-ink/5">
                      <td className="py-2">{k.connector ? CONNECTOR_LABEL[k.connector] : k.type}</td>
                      <td className="py-2">{k.powerKw ? `${k.powerKw} kW` : '—'}</td>
                      <td className="py-2">{k.quantity}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="mt-2 text-sm text-ink-soft">Connector details haven’t been reported.</p>
            )}
          </section>
          <section className="card grid gap-4 p-5 text-sm sm:grid-cols-2">
            <div><p className="text-ink-faint">Top speed</p><p className="font-semibold">{speedLabel(c.maxPowerKw)}</p></div>
            <div><p className="text-ink-faint">Operator</p><p className="font-semibold">{c.operator ?? 'Not reported'}</p></div>
            <div><p className="text-ink-faint">Cost</p><p className="font-semibold">{c.usageCost ?? 'Check the charger or operator app'}</p></div>
            <div><p className="text-ink-faint">Access</p><p className="font-semibold">{c.usageType ?? 'Not reported'}</p></div>
            <div><p className="text-ink-faint">Charging bays</p><p className="font-semibold">{c.points}</p></div>
            <div><p className="text-ink-faint">Status</p><p className="font-semibold">{c.status ?? (c.operational ? 'Operational' : 'Not working')}</p></div>
          </section>
          <p className="text-xs text-ink-faint">
            Source: {c.dataProvider ?? 'Open Charge Map contributors'}
            {c.dataLicence && ` — ${c.dataLicence}`}. Via <a href="https://openchargemap.org" className="underline">Open Charge Map</a>.
            Details can change; check before you travel. <a href={c.sourceUrl} target="_blank" rel="noopener noreferrer" className="underline">Report a change</a>
          </p>
        </div>

        <aside className="space-y-4">
          <div className="rounded-2xl bg-brand-50 p-5">
            <p className="font-semibold text-brand-900">Prefer to charge at a neighbour’s?</p>
            <p className="mt-1 text-sm text-brand-800">Book a home charger nearby, often cheaper than public charging.</p>
            {neighbours.length > 0 ? (
              <ul className="mt-3 space-y-2 text-sm">
                {neighbours.map((n) => (
                  <li key={n.id}>
                    <Link href={`/chargers/${n.id}`} className="block rounded-xl bg-white p-3 hover:ring-2 hover:ring-brand-200">
                      <span className="font-semibold">{n.title}</span>
                      <span className="block text-brand-800">{priceLabel(n.pricing)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <Link href={`/find?show=neighbour&lat=${c.lat}&lng=${c.lng}`} className="mt-3 inline-block text-sm font-semibold text-brand-700">Search neighbour chargers →</Link>
            )}
          </div>
        </aside>
      </div>

      {c.nearby.length > 0 && (
        <section className="mt-10">
          <h2 className="text-xl font-bold">Other charge points nearby</h2>
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            {c.nearby.map((n) => <PublicChargerListItem key={n.id} c={n} />)}
          </div>
        </section>
      )}
    </div>
  );
}
