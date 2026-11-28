'use client';

import { useEffect, useState } from 'react';
import { PageTitle } from '@/components/ui';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { formatGBP } from '@/lib/format';

const ACCOUNT_LABEL: Record<string, string> = {
  DRIVER_CARD: 'Taken from drivers’ cards',
  HOST_PENDING: 'Host earnings on 24h hold',
  HOST_AVAILABLE: 'Host earnings available',
  HOST_PAYOUT: 'Paid out to hosts',
  PLATFORM_REVENUE: 'Platform revenue (ex VAT)',
  VAT_PAYABLE: 'VAT owed to HMRC',
  REFUNDS: 'Refunded to drivers',
};

export default function AdminPayouts() {
  const { user } = useAuth();
  const [payouts, setPayouts] = useState<any[]>([]);
  const [ledger, setLedger] = useState<{ accounts: Array<{ account: string; pence: number }>; balanced: boolean } | null>(null);
  useEffect(() => {
    api.admin.payouts().then(setPayouts);
    if (user?.roles.includes('ADMIN')) api.admin.ledger().then(setLedger);
  }, [user]);

  return (
    <>
      <PageTitle title="Payouts & ledger" />
      {ledger && (
        <div className="card mb-6 p-6">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">Ledger</h2>
            <span className={`rounded-full px-3 py-1 text-xs font-semibold ${ledger.balanced ? 'bg-brand-50 text-brand-800' : 'bg-red-50 text-red-700'}`}>{ledger.balanced ? 'Balanced' : 'NOT balanced — investigate'}</span>
          </div>
          <dl className="mt-4 grid gap-3 text-sm md:grid-cols-2">
            {ledger.accounts.map((a) => (
              <div key={a.account} className="flex justify-between rounded-lg bg-brand-50/50 px-3 py-2">
                <dt>{ACCOUNT_LABEL[a.account] ?? a.account}</dt>
                <dd className="font-semibold">{formatGBP(Math.abs(a.pence))}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}
      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-brand-50 text-left text-xs uppercase text-ink-soft">
            <tr><th className="p-3">Date</th><th>Host</th><th>Amount</th><th>Status</th><th>Reference</th></tr>
          </thead>
          <tbody className="divide-y divide-ink/5">
            {payouts.map((p) => (
              <tr key={p.id}>
                <td className="p-3">{new Date(p.createdAt).toLocaleString('en-GB')}</td>
                <td>{p.host.firstName} {p.host.lastName}</td>
                <td className="font-medium">{formatGBP(p.amountPence)}</td>
                <td>{p.status}{p.failure ? ` — ${p.failure}` : ''}</td>
                <td className="font-mono text-xs">{p.providerRef ?? '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
