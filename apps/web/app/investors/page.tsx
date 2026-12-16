import type { Metadata } from 'next';
import Link from 'next/link';
import { SUPPORT_EMAIL } from '@/components/LegalPage';

export const metadata: Metadata = {
  title: 'Investors: back the UK’s neighbour-to-neighbour EV charging network',
  description: 'EVShare turns private home chargers into a shared charging network for UK drivers without a driveway. Request our investor deck.',
  alternates: { canonical: '/investors' },
};

const DECK_MAILTO = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent('EVShare investor deck request')}&body=${encodeURIComponent('Name:\nFirm or fund (if any):\nPhone:\n')}`;

const MODEL: Array<[string, string]> = [
  ['Low host commission', 'Hosts set their own price and keep almost all of it: EVShare takes a small 1–5% commission, so sharing is worth their while.'],
  ['Per-session driver fee', 'Drivers pay a small flat booking fee on each session, which scales with the number of charges, not the size of the charge.'],
  ['Own payments rail', 'Payments run through DBS Group’s own payment gateway, so EVShare earns on processing that other platforms pay away.'],
];

const BUILT: Array<[string, string]> = [
  ['Marketplace live on the web', 'Drivers find, book and pay; hosts list chargers, set prices and track earnings.'],
  ['Smart charger support', 'OCPP 1.6J chargers connect directly for exact kWh billing and remote start and stop.'],
  ['Mobile apps', 'iOS and Android apps built on the same platform, with Android being prepared for Google Play.'],
  ['Public charging data', 'Public charge points and local town pages help drivers and bring in search traffic.'],
];

const WHY: Array<[string, string]> = [
  ['A real gap', 'Many UK drivers have no driveway, while home chargers sit unused most of the day. EVShare connects the two.'],
  ['No hardware to install', 'The network grows from chargers that are already on the wall, so it can expand without building sites.'],
  ['Payments in-house', 'Owning the payment flow improves margins and lets us pay hosts quickly.'],
  ['An experienced operator', 'Run by DBS Group, which already builds and runs payments, telecom and app products.'],
];

export default function InvestorsPage() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-12">
      <p className="text-sm font-semibold text-brand-700">Investors</p>
      <h1 className="mt-1 text-3xl font-extrabold md:text-4xl">Turning every home charger into a charge point</h1>
      <p className="mt-3 max-w-2xl text-lg text-ink-soft">
        EVShare is a UK peer-to-peer EV charging marketplace. Drivers book a neighbour’s charger by the hour; hosts earn from a charger they already own.
      </p>
      <div className="mt-6 flex flex-wrap gap-2">
        <a href={DECK_MAILTO} className="btn-primary">Request the investor deck</a>
        <Link href="/team" className="btn-secondary">Meet the team</Link>
      </div>

      <section className="mt-12">
        <h2 className="text-xl font-bold">Why EVShare</h2>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          {WHY.map(([t, d]) => (
            <div key={t} className="card p-5">
              <h3 className="font-semibold">{t}</h3>
              <p className="mt-1 text-sm text-ink-soft">{d}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mt-12">
        <h2 className="text-xl font-bold">How we make money</h2>
        <div className="mt-4 grid gap-4 md:grid-cols-3">
          {MODEL.map(([t, d]) => (
            <div key={t} className="card p-5">
              <h3 className="font-semibold">{t}</h3>
              <p className="mt-1 text-sm text-ink-soft">{d}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mt-12">
        <h2 className="text-xl font-bold">What’s built</h2>
        <ul className="mt-4 space-y-3">
          {BUILT.map(([t, d]) => (
            <li key={t} className="card flex gap-4 p-5">
              <span className="mt-1 h-3 w-3 shrink-0 rounded-full bg-brand-500" aria-hidden />
              <div>
                <p className="font-semibold">{t}</p>
                <p className="mt-1 text-sm text-ink-soft">{d}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-12 card bg-brand-900 p-8 text-brand-100">
        <h2 className="text-2xl font-bold text-white">Talk to us</h2>
        <p className="mt-2 max-w-2xl">
          We’re speaking with investors and strategic partners. Request the deck and we’ll be in touch with details of the round.
        </p>
        <a href={DECK_MAILTO} className="mt-5 inline-block rounded-xl bg-spark px-5 py-3 font-semibold text-ink">Request the investor deck</a>
        <p className="mt-3 text-sm text-brand-200">Or email {SUPPORT_EMAIL}</p>
      </section>

      <p className="mt-10 text-xs text-ink-faint">
        This page is for information only and is not an offer of shares or an invitation to invest. EVShare is operated by Digital Bot Solutions Ltd, company number 14470283.
      </p>
    </div>
  );
}
