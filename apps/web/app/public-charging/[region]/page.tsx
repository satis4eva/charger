import { PUBLIC_DATA_ATTRIBUTION } from '@charger/api-client';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { fetchPublic } from '@/lib/server-api';

export const revalidate = 3600;

type Region = { region: string; slug: string; total: number; areas: Array<{ area: string; slug: string; count: number; rapid: number }> };

export async function generateMetadata({ params }: { params: Promise<{ region: string }> }): Promise<Metadata> {
  const { region } = await params;
  const r = await fetchPublic<Region>(`/regions/${region}`);
  if (!r) return { title: 'Region not found' };
  return {
    title: `EV charging points in ${r.region}`,
    description: `${r.total.toLocaleString('en-GB')} public EV charge points across ${r.areas.length} areas in ${r.region}, plus neighbour chargers you can book.`,
    alternates: { canonical: `/public-charging/${region}` },
  };
}

export default async function RegionPage({ params }: { params: Promise<{ region: string }> }) {
  const { region } = await params;
  const r = await fetchPublic<Region>(`/regions/${region}`);
  if (!r) notFound();

  return (
    <div className="mx-auto max-w-6xl px-4 py-12">
      <nav className="text-sm text-ink-faint"><Link href="/public-charging" className="hover:text-ink">UK charge points</Link> › {r.region}</nav>
      <h1 className="mt-2 text-3xl font-extrabold md:text-4xl">EV charging points in {r.region}</h1>
      <p className="mt-3 max-w-2xl text-lg text-ink-soft">
        {r.total.toLocaleString('en-GB')} public charge points in {r.areas.length} areas. Pick an area to see chargers by speed and operator.
      </p>
      <ul className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {r.areas.map((a) => (
          <li key={a.slug}>
            <Link href={`/ev-charging/${a.slug}`} className="card flex items-center justify-between gap-3 p-4 hover:ring-2 hover:ring-brand-200">
              <span className="font-semibold">{a.area}</span>
              <span className="text-right text-sm text-ink-soft">
                {a.count} points{a.rapid > 0 && <span className="block text-xs text-sky-700">{a.rapid} rapid</span>}
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <p className="mt-10 text-xs text-ink-faint">{PUBLIC_DATA_ATTRIBUTION}. <Link href="/public-charging#data" className="underline">About this data</Link></p>
    </div>
  );
}
