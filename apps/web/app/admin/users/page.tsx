'use client';

import { useCallback, useEffect, useState } from 'react';
import { PageTitle } from '@/components/ui';
import { api } from '@/lib/api';

export default function AdminUsers() {
  const [q, setQ] = useState('');
  const [role, setRole] = useState('');
  const [items, setItems] = useState<any[]>([]);
  const load = useCallback(() => api.admin.users(q || undefined, (role || undefined) as never).then(setItems), [q, role]);
  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);

  return (
    <>
      <PageTitle title="Users" />
      <div className="mb-4 flex gap-2">
        <input className="input max-w-xs" placeholder="Name, email or phone" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="input w-auto" value={role} onChange={(e) => setRole(e.target.value)}>
          <option value="">All roles</option>
          {['DRIVER', 'HOST', 'SUPPORT', 'ADMIN'].map((r) => <option key={r}>{r}</option>)}
        </select>
      </div>
      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-brand-50 text-left text-xs uppercase text-ink-soft">
            <tr><th className="p-3">Name</th><th>Contact</th><th>Roles</th><th>ID check</th><th>Rating</th><th>Joined</th><th /></tr>
          </thead>
          <tbody className="divide-y divide-ink/5">
            {items.map((u) => (
              <tr key={u.id} className={u.suspendedAt ? 'opacity-60' : ''}>
                <td className="p-3 font-medium">{u.firstName} {u.lastName}</td>
                <td>{u.email}<br /><span className="text-ink-faint">{u.phone}</span></td>
                <td>{u.roles.join(', ')}</td>
                <td>{u.kycStatus}{u.payoutsEnabled ? ' · payouts on' : ''}</td>
                <td>{u.ratingAvg ? `${u.ratingAvg.toFixed(1)} (${u.ratingCount})` : '—'}</td>
                <td>{new Date(u.createdAt).toLocaleDateString('en-GB')}</td>
                <td className="pr-3 text-right">
                  {u.suspendedAt ? (
                    <button className="text-brand-700" onClick={async () => { await api.admin.unsuspend(u.id); load(); }}>Unsuspend</button>
                  ) : (
                    <button className="text-red-700" onClick={async () => { const reason = window.prompt('Reason for suspending'); if (reason) { await api.admin.suspend(u.id, reason); load(); } }}>Suspend</button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
