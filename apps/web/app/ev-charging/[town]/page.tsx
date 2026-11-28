import { CONNECTOR_LABEL, priceLabel } from '@charger/api-client';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { lookupPlace, searchNear } from '@/lib/server-api';

export const revalidate = 3600;

const title = (slug: string) => slug.split('-').map((w) => w[0]!.toUpperCase() + w.slice(1)).join(' ');

export async function generateMetadata({ params }: { params: Promise<{ town: string }> }): Promise<Metadata> {
  const name = title((await params).town);
  return {
    title: `Home EV charging in ${name} — book a neighbour’s charger`,
    description: `Book a home EV charger in ${name} by the hour or kWh, often cheaper than public charging. Or share your charger in ${name} and earn.`,
    alternates: { canonical: `/ev-charging/${(await params).town}` },
  };
}

export default async function TownPage({ params }: { params: Promise<{ town: string }> }) {
  const slug = (await params).town;
  const place = await lookupPlace(title(slug));
  if (!place) notFound();
  const chargers = await searchNear(place.lat, place.lng, 10_000);

  return (
    <div className="mx-auto max-w-5xl px-4 py-12">
      <h1 className="text-3xl font-extrabold md:text-4xl">Home EV charging in {place.name}</h1>
      <p className="mt-3 max-w-2xl text-lg text-ink-soft">
        {chargers.length
          ? `${chargers.length} home charger${chargers.length === 1 ? '' : 's'} you can book in and around ${place.name}. No driveway needed — park at a neighbour’s, plug in and pay through the app.`
          : `No home chargers are listed in ${place.name} yet. If you have one, you could be the first host here.`}
      </p>
      <div className="mt-6 flex gap-2">
        <Link href={`/find?q=${encodeURIComponent(place.name)}`} className="btn-primary">See the map</Link>
        <Link href="/host" className="btn-secondary">Share your charger in {place.name}</Link>
      </div>

      {chargers.length > 0 && (
        <ul className="mt-10 grid gap-4 md:grid-cols-2">
          {chargers.slice(0, 12).map((c) => (
            <li key={c.id}>
              <Link href={`/chargers/${c.id}`} className="card block p-4 hover:ring-2 hover:ring-brand-200">
                <p className="font-semibold">{c.title}</p>
                <p className="text-sm text-ink-soft">{c.town} · {c.powerKw} kW · {CONNECTOR_LABEL[c.connector]}</p>
                <p className="mt-1 font-bold text-brand-800">{priceLabel(c.pricing)}</p>
              </Link>
            </li>
          ))}
        </ul>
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
