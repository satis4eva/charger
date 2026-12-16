import type { Metadata } from 'next';
import Link from 'next/link';
import { TEAM } from '@/lib/team';
import { SUPPORT_EMAIL } from '@/components/LegalPage';

export const metadata: Metadata = {
  title: 'Our team: the people behind EVShare',
  description: 'EVShare is built and run in the UK by Digital Bot Solutions Ltd, part of DBS Group, a payments, telecom and app development business.',
  alternates: { canonical: '/team' },
};

const STRENGTHS: Array<[string, string]> = [
  ['Payments', 'DBS Group runs its own payments business, so driver payments and host payouts are handled in-house rather than bolted on.'],
  ['App development', 'The EVShare website, host dashboard and iOS and Android apps are designed and built by our own team.'],
  ['Telecom and connectivity', 'Years of running connected services help us keep smart chargers online and sessions reliable.'],
  ['Digital marketing', 'We grow local communities of hosts and drivers town by town, with our own marketing team.'],
];

function initials(name: string) {
  return name.split(/\s+/).map((p) => p[0]).slice(0, 2).join('').toUpperCase();
}

export default function TeamPage() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-12">
      <p className="text-sm font-semibold text-brand-700">About us</p>
      <h1 className="mt-1 text-3xl font-extrabold md:text-4xl">The team behind EVShare</h1>
      <p className="mt-3 max-w-2xl text-lg text-ink-soft">
        EVShare is built and run in the UK by Digital Bot Solutions Ltd, part of{' '}
        <a href="https://dbsgroup.io" className="text-brand-700 underline">DBS Group</a>. We want every EV driver to have a
        charger nearby, and every charger owner to earn from the hours theirs sits idle.
      </p>

      {TEAM.length > 0 && (
        <section className="mt-12">
          <h2 className="text-xl font-bold">Meet the team</h2>
          <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {TEAM.map((m) => (
              <li key={m.name} className="card p-5">
                {m.photo ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={m.photo} alt={m.name} className="h-20 w-20 rounded-full object-cover" />
                ) : (
                  <span className="flex h-20 w-20 items-center justify-center rounded-full bg-brand-100 text-2xl font-bold text-brand-800">{initials(m.name)}</span>
                )}
                <p className="mt-4 font-semibold">{m.name}</p>
                <p className="text-sm font-medium text-brand-700">{m.role}</p>
                <p className="mt-2 text-sm text-ink-soft">{m.bio}</p>
                {m.linkedin && (
                  <a href={m.linkedin} target="_blank" rel="noopener noreferrer" className="mt-3 inline-block text-sm text-brand-700 underline">LinkedIn</a>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="mt-12">
        <h2 className="text-xl font-bold">What we bring</h2>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          {STRENGTHS.map(([t, d]) => (
            <div key={t} className="card p-5">
              <h3 className="font-semibold">{t}</h3>
              <p className="mt-1 text-sm text-ink-soft">{d}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mt-12 card bg-brand-50 p-6">
        <h2 className="text-xl font-bold">Work with us</h2>
        <p className="mt-2 text-ink-soft">
          Partners, installers, councils and people who want to join us: email{' '}
          <a href={`mailto:${SUPPORT_EMAIL}?subject=Working with EVShare`} className="text-brand-700 underline">{SUPPORT_EMAIL}</a>.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Link href="/investors" className="btn-primary">Investor information</Link>
          <Link href="/host" className="btn-secondary">Share your charger</Link>
        </div>
      </section>

      <p className="mt-10 text-xs text-ink-faint">
        Digital Bot Solutions Ltd, registered in England and Wales, company number 14470283. Registered office: 434 Alexandra Avenue, Harrow, England, HA2 9TW.
      </p>
    </div>
  );
}
