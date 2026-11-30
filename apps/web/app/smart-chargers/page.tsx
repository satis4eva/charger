import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'Smart chargers (OCPP): connect your charger to EVShare',
  description: 'Connect an OCPP 1.6 charger to EVShare for exact kWh billing, remote start and stop, and no dashboard photos. Free for hosts.',
  alternates: { canonical: '/smart-chargers' },
};

const STEPS: Array<[string, string]> = [
  ['List your charger', 'Add your charger on EVShare if you haven’t already. It’s free.'],
  ['Get your connection details', 'On your charger’s page in the host dashboard, open “Smart charger connection” and click “Connect my charger”. You get a server URL, a charge point ID and a password.'],
  ['Enter them in your charger', 'In your charger’s app or installer settings, find “OCPP”, “Backend” or “Central system”. Choose OCPP 1.6 (JSON), paste the URL and ID, and use the password for basic authentication.'],
  ['Restart and check', 'Restart the charger. Your charger’s page shows “Connected” within about a minute, with its make, status and live power.'],
];

const FAQ: Array<[string, string]> = [
  ['Which chargers work?', 'Any charger that lets you set your own OCPP 1.6J backend. Many Wallbox, Easee and Alfen chargers and most business chargers do. Some popular home brands, such as Ohme, Zappi, Pod Point and Hypervolt, only connect to their own cloud, so they use the photo method for now.'],
  ['Can I still charge my own car?', 'Yes. Your own charging works exactly as before and is never billed. EVShare only bills energy used during a booking.'],
  ['What changes for drivers?', 'No dashboard photos. They tap Start charging and EVShare switches the charger on; they tap Finish, or simply unplug, and it stops. They pay for the exact kWh your charger measured.'],
  ['Is it secure?', 'Your charger connects over an encrypted connection (TLS) and must give its own password. You can make a new password or disconnect at any time from your charger’s page.'],
  ['Does it cost anything?', 'No. Smart charger connection is free for every host.'],
  ['I run a car park, hotel or business site', 'Business chargers that speak OCPP connect the same way, one charger at a time. Contact us if you have many chargers or need load balancing.'],
];

export default function SmartChargersPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-12">
      <p className="text-sm font-semibold text-brand-700">For hosts</p>
      <h1 className="mt-1 text-3xl font-extrabold md:text-4xl">Connect your smart charger</h1>
      <p className="mt-3 max-w-2xl text-lg text-ink-soft">
        Chargers that support OCPP, the open standard for smart chargers, can connect straight to EVShare. You get exact kWh billing and automatic start and stop, and drivers don’t need to photograph their dashboard.
      </p>
      <div className="mt-6 flex flex-wrap gap-2">
        <Link href="/host" className="btn-primary">Go to your host dashboard</Link>
        <Link href="/host/chargers/new" className="btn-secondary">List a charger</Link>
      </div>

      <section className="mt-12 grid gap-4 md:grid-cols-3">
        {[
          ['Exact billing', 'Drivers pay for the kWh your charger measures, not an estimate from a photo.'],
          ['Hands-free sessions', 'EVShare starts and stops your charger for each booking.'],
          ['Live status', 'See if your charger is online and how much it’s delivering right now.'],
        ].map(([t, d]) => (
          <div key={t} className="card p-5">
            <h2 className="font-semibold">{t}</h2>
            <p className="mt-1 text-sm text-ink-soft">{d}</p>
          </div>
        ))}
      </section>

      <section className="mt-12">
        <h2 className="text-xl font-bold">How to connect, in four steps</h2>
        <ol className="mt-4 space-y-3">
          {STEPS.map(([t, d], i) => (
            <li key={t} className="card flex gap-4 p-5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-700 font-bold text-white">{i + 1}</span>
              <div>
                <p className="font-semibold">{t}</p>
                <p className="mt-1 text-sm text-ink-soft">{d}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section className="mt-12">
        <h2 className="text-xl font-bold">Questions</h2>
        <div className="mt-4 space-y-3">
          {FAQ.map(([q, a]) => (
            <details key={q} className="card p-5">
              <summary className="cursor-pointer font-semibold">{q}</summary>
              <p className="mt-2 text-sm leading-relaxed text-ink-soft">{a}</p>
            </details>
          ))}
        </div>
      </section>

      <p className="mt-10 text-xs text-ink-faint">Technical details: OCPP 1.6J over WebSocket (wss), security profile 1 (HTTP Basic authentication over TLS). Each charger gets its own URL, ID and password.</p>
    </div>
  );
}
