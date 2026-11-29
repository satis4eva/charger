import type { Metadata } from 'next';
import Link from 'next/link';
import { GUIDES } from '@/lib/guides';

export const metadata: Metadata = {
  title: 'EV charging guides',
  description: 'Plain-English guides to EV connectors, charging speeds, costs and charging without a driveway.',
  alternates: { canonical: '/guides' },
};

export default function GuidesPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-12">
      <h1 className="text-3xl font-extrabold md:text-4xl">EV charging guides</h1>
      <p className="mt-3 text-lg text-ink-soft">Short, plain-English answers to the questions new EV drivers ask most.</p>
      <ul className="mt-8 grid gap-4 md:grid-cols-2">
        {GUIDES.map((g) => (
          <li key={g.slug}>
            <Link href={`/guides/${g.slug}`} className="card block h-full p-5 hover:ring-2 hover:ring-brand-200">
              <p className="font-semibold">{g.title}</p>
              <p className="mt-1 text-sm text-ink-soft">{g.summary}</p>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
