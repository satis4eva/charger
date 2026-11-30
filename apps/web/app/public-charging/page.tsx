import { PUBLIC_DATA_ATTRIBUTION } from '@charger/api-client';
import type { Metadata } from 'next';
import Link from 'next/link';
import { GUIDES } from '@/lib/guides';
import { fetchPublic } from '@/lib/server-api';

export const revalidate = 3600;

export const metadata: Metadata = {
  title: 'Public EV charging points across the UK',
  description: 'Find public EV charge points by region and town: rapid hubs, car parks and lamp-post chargers, plus neighbour chargers you can book on EVShare.',
  alternates: { canonical: '/public-charging' },
};

type Region = { region: string; slug: string; count: number; areas: number };
type Stats = { total: number; areas: number; regions: number; lastImport: string | null; providers?: Array<{ provider: string; licence: string | null; count: number }> };
type Area = { area: string; slug: string; region: string; regionSlug: string; count: number };

export default async function PublicChargingPage() {
  const [regions, stats, areas] = await Promise.all([
    fetchPublic<Region[]>('/regions'),
    fetchPublic<Stats>('/stats'),
    fetchPublic<Area[]>('/areas'),
  ]);
  const top = [...(areas ?? [])].sort((a, b) => b.count - a.count).slice(0, 24);

  return (
    <div className="mx-auto max-w-6xl px-4 py-12">
      <h1 className="text-3xl font-extrabold md:text-4xl">Public EV charging points in the UK</h1>
      <p className="mt-3 max-w-2xl text-lg text-ink-soft">
        {stats?.total
          ? `${stats.total.toLocaleString('en-GB')} public charge points across ${stats.areas} areas. Search near you, or browse by region and town.`
          : 'Browse public charge points by region and town, or search the map near you.'}
      </p>
      <div className="mt-6 flex flex-wrap gap-2">
        <Link href="/find?show=all" className="btn-primary">Open the map</Link>
        <Link href="/find?show=neighbour" className="btn-secondary">Book a neighbour’s charger</Link>
      </div>

      {regions && regions.length > 0 && (
        <section className="mt-12">
          <h2 className="text-xl font-bold">Browse by region</h2>
          <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {regions.map((r) => (
              <li key={r.slug}>
                <Link href={`/public-charging/${r.slug}`} className="card flex items-center justify-between p-4 hover:ring-2 hover:ring-brand-200">
                  <span className="font-semibold">{r.region}</span>
                  <span className="text-sm text-ink-soft">{r.count.toLocaleString('en-GB')} points</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {top.length > 0 && (
        <section className="mt-12">
          <h2 className="text-xl font-bold">Popular areas</h2>
          <ul className="mt-4 grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-3 lg:grid-cols-4">
            {top.map((a) => (
              <li key={a.slug}>
                <Link href={`/ev-charging/${a.slug}`} className="hover:text-brand-700">{a.area}</Link> <span className="text-ink-faint">({a.count})</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="mt-12">
        <h2 className="text-xl font-bold">Charging guides</h2>
        <ul className="mt-4 grid gap-3 md:grid-cols-2">
          {GUIDES.slice(0, 6).map((g) => (
            <li key={g.slug}>
              <Link href={`/guides/${g.slug}`} className="card block p-4 hover:ring-2 hover:ring-brand-200">
                <p className="font-semibold">{g.title}</p>
                <p className="mt-1 text-sm text-ink-soft">{g.summary}</p>
              </Link>
            </li>
          ))}
        </ul>
        <Link href="/guides" className="mt-4 inline-block text-sm font-semibold text-brand-700">All guides →</Link>
      </section>

      <section id="data" className="mt-12 rounded-2xl bg-brand-50 p-6 text-sm text-brand-900">
        <h2 className="font-semibold">About this data</h2>
        <p className="mt-2">
          Public charge point locations come from <a href="https://openchargemap.org" className="underline">Open Charge Map</a>, a community-run open
          database. User contributions are licensed under <a href="https://creativecommons.org/licenses/by/4.0/" className="underline">CC BY 4.0</a>; imported
          records keep their original provider’s open licence, shown on each charge point page. We refresh the data every night.
          Details can be out of date, so check the charger or the operator’s app before you travel. Spotted a mistake? Use the “Report a change” link on the charge point page.
        </p>
        {stats?.providers && stats.providers.length > 0 && (
          <>
            <h3 className="mt-4 font-semibold">Data providers and licences</h3>
            <ul className="mt-2 space-y-1">
              {stats.providers.map((p) => (
                <li key={`${p.provider}-${p.licence}`}>
                  {p.provider}{p.licence ? ` — ${p.licence}` : ''} <span className="text-brand-700">({p.count.toLocaleString('en-GB')} points)</span>
                </li>
              ))}
            </ul>
          </>
        )}
        <p className="mt-4 text-brand-800">
          {PUBLIC_DATA_ATTRIBUTION}.{stats?.lastImport && ` Last updated ${new Date(stats.lastImport).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}.`}
        </p>
      </section>
    </div>
  );
}
