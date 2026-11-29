import Link from 'next/link';
import { EarningsCalculator } from '@/components/EarningsCalculator';
import { HeroSearch } from '@/components/HeroSearch';

const DRIVER_STEPS = [
  { t: 'Find a charger nearby', d: 'Search the map for home chargers on your street or where you’re going.' },
  { t: 'Book a time', d: 'See the full price before you book. Instant Book chargers confirm straight away.' },
  { t: 'Park, plug in, go', d: 'Check in, snap your dashboard, charge. You pay automatically at the end.' },
];

const HOST_STEPS = [
  { t: 'List your charger', d: 'Add photos, set your price and when it’s free. Takes about 10 minutes.' },
  { t: 'Accept bookings', d: 'Approve each request with one tap, or let drivers Instant Book.' },
  { t: 'Get paid', d: 'Earnings land in your wallet 24 hours after each session. Withdraw any time.' },
];

export default function Home() {
  return (
    <>
      <section className="relative overflow-hidden bg-brand-800 text-white">
        <div className="absolute inset-0 opacity-20 [background:radial-gradient(circle_at_80%_20%,#f5b301_0,transparent_40%),radial-gradient(circle_at_10%_90%,#3fae85_0,transparent_45%)]" />
        <div className="relative mx-auto grid max-w-6xl gap-10 px-4 py-16 md:grid-cols-2 md:py-24">
          <div>
            <span className="chip bg-white/10 text-brand-100">UK community charging</span>
            <h1 className="mt-4 text-4xl font-extrabold leading-tight md:text-5xl">No driveway? Charge at a neighbour’s.</h1>
            <p className="mt-4 max-w-md text-lg text-brand-100">Book a home EV charger near you for less than public charging — or share yours and earn from the hours it sits idle.</p>
            <HeroSearch />
            <p className="mt-3 text-sm text-brand-200">
              Got a charger? <Link href="/host" className="font-semibold text-white underline">Start earning</Link>
            </p>
          </div>
          <div className="hidden items-center md:flex">
            <div className="card w-full p-5 text-ink">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-ink-soft">Tonight, 19:00–07:00</p>
                  <p className="text-lg font-bold">Driveway 7kW wallbox</p>
                  <p className="text-sm text-ink-soft">0.3 miles away · Instant Book</p>
                </div>
                <span className="rounded-xl bg-brand-50 px-3 py-2 text-right">
                  <span className="block text-xl font-extrabold text-brand-800">36p</span>
                  <span className="text-xs text-brand-700">per kWh</span>
                </span>
              </div>
              <div className="mt-4 h-2 rounded-full bg-brand-100">
                <div className="h-2 w-3/4 rounded-full bg-brand-500" />
              </div>
              <div className="mt-2 flex justify-between text-xs text-ink-soft">
                <span>30% → 100%</span>
                <span>about 45 kWh · £17.17 total</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto grid max-w-6xl gap-10 px-4 py-16 md:grid-cols-2">
        {[
          { title: 'For drivers', steps: DRIVER_STEPS, cta: { href: '/find', label: 'Find a charger' } },
          { title: 'For hosts', steps: HOST_STEPS, cta: { href: '/host', label: 'Share your charger' } },
        ].map((col) => (
          <div key={col.title} className="card p-6 md:p-8">
            <h2 className="text-2xl font-bold">{col.title}</h2>
            <ol className="mt-6 space-y-5">
              {col.steps.map((s, i) => (
                <li key={s.t} className="flex gap-4">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-700 text-sm font-bold text-white">{i + 1}</span>
                  <div>
                    <p className="font-semibold">{s.t}</p>
                    <p className="text-sm text-ink-soft">{s.d}</p>
                  </div>
                </li>
              ))}
            </ol>
            <Link href={col.cta.href} className="btn-primary mt-6">{col.cta.label}</Link>
          </div>
        ))}
      </section>

      <section id="earnings" className="mx-auto max-w-6xl px-4">
        <EarningsCalculator />
      </section>

      <section className="mx-auto max-w-6xl px-4 py-16">
        <h2 className="text-2xl font-bold">Why EVShare</h2>
        <div className="mt-6 grid gap-4 md:grid-cols-4">
          {[
            ['One account, both roles', 'Charge your car and share your charger from the same account.'],
            ['Pay for what you use', 'Most hosts price per kWh, so you pay for the energy you actually get.'],
            ['Hosts paid fast', 'Earnings are available 24 hours after a session. Withdraw from £5.'],
            ['Safe and verified', 'ID-checked hosts, two-way reviews, in-app chat with numbers hidden.'],
          ].map(([t, d]) => (
            <div key={t} className="card p-5">
              <p className="font-semibold">{t}</p>
              <p className="mt-1 text-sm text-ink-soft">{d}</p>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}
