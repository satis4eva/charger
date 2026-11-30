import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = { title: 'How it works' };

const FAQ: Array<[string, string, string?]> = [
  ['How do I pay?', 'Add a card in the app. When you book we hold the estimated amount plus 20%. At the end of your session we charge only for what you used and release the rest.'],
  ['How is the price worked out?', 'Most hosts charge per kWh. You photograph your dashboard when you start and finish; we work out the energy from your battery size, or read it straight from smart chargers. A flat 60p booking fee (50p plus VAT) is added to each session and shown before you book.'],
  ['Can I cancel?', 'Free until 2 hours before your start time. After that, 50% of the estimate goes to the host. If you don’t turn up within 30 minutes, it counts as a late cancellation.'],
  ['What if something goes wrong?', 'Raise a query within 24 hours of your session. The host’s payment is paused and our team decides within 48 hours, using both dashboard photos and your messages.'],
  ['Do I need my own cable?', 'For chargers listed as “Type 2 socket”, yes — bring your Type 2 cable. “Tethered” chargers have a cable attached.'],
  ['How do hosts get paid?', 'Earnings go into your EVShare wallet and become available 24 hours after each session. Withdraw any time from £5, or turn on automatic Monday payouts.', 'hosts'],
  ['What do hosts need?', 'A charger installed by a qualified electrician, off-street parking you own or have permission to use, and a quick ID check for payouts.', 'hosts'],
  ['Do hosts pay tax?', 'Earnings may count as trading income. HMRC’s trading allowance lets you earn up to £1,000 a year tax-free. We send you a yearly earnings statement. Check your own situation with HMRC or an accountant.', 'hosts'],
  ['Can I connect a smart charger?', 'Yes, if it supports OCPP 1.6. Connect it from your charger’s page in the host dashboard: sessions then start and stop automatically and drivers are billed for the exact kWh, with no photos. See the smart chargers page for the steps.', 'hosts'],
  ['What does it cost hosts?', 'Listing is free. We take just 3% (plus VAT) of each session, so you keep about 96% of what drivers pay for charging.', 'hosts'],
];

export default function HelpPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-12">
      <h1 className="text-3xl font-bold">How EVShare works</h1>
      <div className="mt-8 space-y-3">
        {FAQ.map(([q, a, id]) => (
          <details key={q} id={id} className="card p-5">
            <summary className="cursor-pointer font-semibold">{q}</summary>
            <p className="mt-2 text-sm leading-relaxed text-ink-soft">{a}</p>
          </details>
        ))}
      </div>
      <p className="mt-8 text-sm text-ink-soft">
        Hosts with an OCPP charger: <Link href="/smart-chargers" className="font-semibold text-brand-700">connect your smart charger</Link>.
      </p>
    </div>
  );
}
