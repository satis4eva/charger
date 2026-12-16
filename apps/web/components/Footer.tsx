'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Logo } from './Logo';

const TOWNS = ['London', 'Croydon', 'Manchester', 'Birmingham', 'Leeds', 'Bristol', 'Brighton', 'Glasgow'];

export function Footer() {
  if (usePathname().startsWith('/admin')) return null;
  return (
    <footer className="mt-16 bg-brand-900 text-brand-100">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-12 md:grid-cols-5">
        <div>
          <Logo light />
          <p className="mt-3 text-sm text-brand-200">Charge at a neighbour’s. Earn from your charger.</p>
        </div>
        <div>
          <h4 className="mb-3 text-sm font-semibold text-white">Drivers</h4>
          <ul className="space-y-2 text-sm">
            <li><Link href="/find">Find a charger</Link></li>
            <li><Link href="/signup">Create an account</Link></li>
            <li><Link href="/help">How it works</Link></li>
            <li><Link href="/community-map">Community map</Link></li>
            <li><Link href="/public-charging">Public charge points</Link></li>
            <li><Link href="/guides">Charging guides</Link></li>
          </ul>
        </div>
        <div>
          <h4 className="mb-3 text-sm font-semibold text-white">Hosts</h4>
          <ul className="space-y-2 text-sm">
            <li><Link href="/host">Share your charger</Link></li>
            <li><Link href="/community-map">Drivers near you</Link></li>
            <li><Link href="/#earnings">Earnings calculator</Link></li>
            <li><Link href="/help#hosts">Host guide</Link></li>
            <li><Link href="/smart-chargers">Smart chargers (OCPP)</Link></li>
          </ul>
        </div>
        <div>
          <h4 className="mb-3 text-sm font-semibold text-white">EV charging near you</h4>
          <ul className="grid grid-cols-2 gap-2 text-sm">
            {TOWNS.map((t) => (
              <li key={t}><Link href={`/ev-charging/${t.toLowerCase()}`}>{t}</Link></li>
            ))}
          </ul>
        </div>
        <div>
          <h4 className="mb-3 text-sm font-semibold text-white">Company</h4>
          <ul className="space-y-2 text-sm">
            <li><Link href="/team">Our team</Link></li>
            <li><Link href="/investors">Investors</Link></li>
            <li><a href="mailto:support@dbsgroup.io">Contact us</a></li>
            <li><Link href="/terms">Terms</Link></li>
            <li><Link href="/privacy">Privacy</Link></li>
          </ul>
        </div>
      </div>
      <div className="border-t border-white/10">
        <div className="mx-auto flex max-w-6xl flex-col justify-between gap-2 px-4 py-5 text-xs text-brand-200 md:flex-row">
          <span>
            © {new Date().getFullYear()} EVShare. <Link href="/team">Team</Link> · <Link href="/investors">Investors</Link> · <Link href="/terms">Terms</Link> · <Link href="/privacy">Privacy</Link>
            <span className="mt-1 block text-xs opacity-80">EVShare is operated by Digital Bot Solutions Ltd, registered in England and Wales, company number 14470283. Registered office: 434 Alexandra Avenue, Harrow, England, HA2 9TW.</span>
          </span>
          <a href="https://dbsgroup.io" className="hover:text-white">Powered by dbsgroup.io</a>
        </div>
      </div>
    </footer>
  );
}
