'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Logo } from '@/components/Logo';
import { RequireAuth, useAuth } from '@/lib/auth';

const NAV = [
  ['/admin', 'Overview'],
  ['/admin/disputes', 'Queries'],
  ['/admin/bookings', 'Bookings'],
  ['/admin/chargers', 'Chargers'],
  ['/admin/users', 'Users'],
  ['/admin/payouts', 'Payouts & ledger'],
];

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const { user, logout } = useAuth();
  return (
    <RequireAuth role="SUPPORT">
      <div className="flex min-h-screen">
        <aside className="hidden w-60 shrink-0 flex-col bg-brand-900 p-5 text-brand-100 md:flex">
          <Link href="/"><Logo light /></Link>
          <p className="mt-1 text-xs text-brand-200">Admin console</p>
          <nav className="mt-8 space-y-1 text-sm">
            {NAV.map(([href, label]) => (
              <Link key={href} href={href} className={`block rounded-lg px-3 py-2 ${path === href ? 'bg-white/10 font-semibold text-white' : 'hover:bg-white/5'}`}>{label}</Link>
            ))}
          </nav>
          <div className="mt-auto text-xs">
            <p>{user?.email}</p>
            <button onClick={logout} className="mt-1 underline">Sign out</button>
          </div>
        </aside>
        <div className="min-w-0 flex-1 p-6 md:p-10">{children}</div>
      </div>
    </RequireAuth>
  );
}
