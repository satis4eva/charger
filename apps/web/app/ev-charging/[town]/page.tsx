import { CONNECTOR_LABEL, PUBLIC_DATA_ATTRIBUTION, priceLabel, type PublicArea, type PublicChargerCard } from '@charger/api-client';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PublicChargerListItem } from '@/components/PublicChargerListItem';
import { fetchPublic, lookupPlace, searchNear } from '@/lib/server-api';

export const revalidate = 3600;

const title = (slug: string) => slug.split('-').map((w) => (w ? w[0]!.toUpperCase() + w.slice(1) : w)).join(' ');

/** A town page works from the public-data area (local authority) if there is one, otherwise from a place search. */
async function resolve(slug: string) {
  const area = await fetchPublic<PublicArea>(`/areas/${slug}`);
  if (area) return { name: area.area, lat: area.lat, lng: area.lng, area };
  const place = await lookupPlace(title(slug));
  return place ? { ...place, area: null } : null;
}

export async function generateMetadata({ params }: { params: Promise<{ town: string }> }): Promise<Metadata> {
  const slug = (await params).town;
  const r = await resolve(slug);
  const name = r?.name ?? title(slug);
  return {
    title: `EV charging in ${name}: public charge points and home chargers to book`,
    description: r?.area
      ? `${r.area.count} public EV charge points in ${name}, by speed and operator, plus neighbour home chargers you can book on EVShare.`
      : `Book a home EV charger in ${name} by the hour or kWh, often cheaper than public charging. Or share your charger in ${name} and earn.`,
    alternates: { canonical: `/ev-charging/${slug}` },
  };
}

export default async function TownPage({ params }: { params: Promise<{ town: string }> }) {
  const slug = (await params).town;
  const r = await resolve(slug);
  if (!r) notFound();
  const chargers = await searchNear(r.lat, r.lng, 10_000);
  const a = r.area;
  // Places that aren't a council area (e.g. "London") still get the public points around them.
  const nearbyPublic = a ? [] : ((await fetchPublic<PublicChargerCard[]>(`/search?lat=${r.lat}&lng=${r.lng}&radiusM=4000&limit=40`)) ?? []);

  return (
    <div className="mx-auto max-w-5xl px-4 py-12">
      {a && (
        <nav className="text-sm text-ink-faint">
          <Link href="/public-charging" className="hover:text-ink">UK charge points</Link>
          {a.regionSlug !== 'other' && <> › <Link href={`/public-charging/${a.regionSlug}`} className="hover:text-ink">{a.region}</Link></>} › {a.area}
        </nav>
      )}
      <h1 className="mt-2 text-3xl font-extrabold md:text-4xl">EV charging in {r.name}</h1>
      <p className="mt-3 max-w-2xl text-lg text-ink-soft">
        {a ? `${a.count} public charge point${a.count === 1 ? '' : 's'} and ` : ''}
        {chargers.length
          ? `${chargers.length} home charger${chargers.length === 1 ? '' : 's'} you can book in and around ${r.name}. No driveway needed: park at a neighbour’s, plug in and pay through the app.`
          : `no neighbour chargers listed in ${r.name} yet. If you have one, you could be the first host here.`}
      </p>
      <div className="mt-6 flex flex-wrap gap-2">
        <Link href={`/find?lat=${r.lat}&lng=${r.lng}`} className="btn-primary">See the map</Link>
        <Link href="/host" className="btn-secondary">Share your charger in {r.name}</Link>
      </div>

      {chargers.length > 0 && (
        <section className="mt-10">
          <h2 className="text-xl font-bold">Book a neighbour’s charger</h2>
          <ul className="mt-4 grid gap-4 md:grid-cols-2">
            {chargers.slice(0, 8).map((c) => (
              <li key={c.id}>
                <Link href={`/chargers/${c.id}`} className="card block p-4 hover:ring-2 hover:ring-brand-200">
                  <p className="font-semibold">{c.title}</p>
                  <p className="text-sm text-ink-soft">{c.town} · {c.powerKw} kW · {CONNECTOR_LABEL[c.connector]}</p>
                  <p className="mt-1 font-bold text-brand-800">{priceLabel(c.pricing)}</p>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {a && (
        <section className="mt-12">
          <h2 className="text-xl font-bold">Public charge points in {a.area}</h2>
          <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {([['Slow', a.bySpeed.slow, 'under 7 kW'], ['Fast', a.bySpeed.fast, '7–22 kW'], ['Rapid', a.bySpeed.rapid, '25–99 kW'], ['Ultra-rapid', a.bySpeed.ultra, '100 kW+']] as const).map(([label, n, sub]) => (
              <div key={label} className="card p-4">
                <dt className="text-sm text-ink-soft">{label} <span className="text-ink-faint">({sub})</span></dt>
                <dd className="text-2xl font-extrabold">{n}</dd>
              </div>
            ))}
          </dl>
          {a.operators.length > 0 && (
            <p className="mt-4 text-sm text-ink-soft">
              Main networks: {a.operators.map((o) => `${o.operator} (${o.count})`).join(', ')}.
            </p>
          )}
          <div className="mt-6 grid gap-3 md:grid-cols-2">
            {a.chargers.map((c) => <PublicChargerListItem key={c.id} c={c} />)}
          </div>
          {a.count > a.chargers.length && (
            <Link href={`/find?show=public&lat=${a.lat}&lng=${a.lng}`} className="mt-4 inline-block text-sm font-semibold text-brand-700">See all {a.count} on the map →</Link>
          )}
          <p className="mt-6 text-xs text-ink-faint">{PUBLIC_DATA_ATTRIBUTION}. <Link href="/public-charging#data" className="underline">About this data</Link></p>
        </section>
      )}

      {nearbyPublic.length > 0 && (
        <section className="mt-12">
          <h2 className="text-xl font-bold">Public charge points near {r.name}</h2>
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            {nearbyPublic.map((c) => <PublicChargerListItem key={c.id} c={c} />)}
          </div>
          <Link href={`/find?show=public&lat=${r.lat}&lng=${r.lng}`} className="mt-4 inline-block text-sm font-semibold text-brand-700">See more on the map →</Link>
          <p className="mt-6 text-xs text-ink-faint">{PUBLIC_DATA_ATTRIBUTION}. <Link href="/public-charging#data" className="underline">About this data</Link></p>
        </section>
      )}

      <section className="mt-12 grid gap-6 md:grid-cols-3">
        {[
          ['Cheaper than most public chargers', 'Hosts set their own price, usually well below rapid and lamp-post charging.'],
          ['Charge overnight near home', 'Regular weekly bookings with a neighbour work like having your own charger.'],
          ['Safe and simple', 'Verified hosts, card payments in the app, and reviews after every session.'],
        ].map(([t, d]) => (
          <div key={t}>
            <h2 className="font-semibold">{t}</h2>
            <p className="mt-1 text-sm text-ink-soft">{d}</p>
          </div>
        ))}
      </section>
    </div>
  );
}
