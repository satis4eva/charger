'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { useAuth } from '@/lib/auth';
import { Logo } from './Logo';

export function Header() {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const path = usePathname();
  if (path.startsWith('/admin')) return null;
  const isHost = user?.roles.includes('HOST');
  const isStaff = user?.roles.some((r) => r === 'ADMIN' || r === 'SUPPORT');

  return (
    <header className="sticky top-0 z-30 border-b border-ink/5 bg-white/90 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4">
        <Link href="/" aria-label="EVShare home">
          <Logo />
        </Link>
        <nav className="hidden items-center gap-6 text-sm font-medium md:flex">
          <Link href="/find" className="text-ink-soft hover:text-ink">Find a charger</Link>
          <Link href="/public-charging" className="text-ink-soft hover:text-ink">Public charging</Link>
          <Link href="/guides" className="text-ink-soft hover:text-ink">Guides</Link>
          <Link href="/host" className="text-ink-soft hover:text-ink">{isHost ? 'Host dashboard' : 'Share your charger'}</Link>
          {user && <Link href="/account/bookings" className="text-ink-soft hover:text-ink">My bookings</Link>}
          {isStaff && <Link href="/admin" className="text-ink-soft hover:text-ink">Admin</Link>}
          {user ? (
            <div className="relative">
              <button onClick={() => setOpen(!open)} className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-100 font-semibold text-brand-800" aria-label="Account menu">
                {user.firstName[0]}
              </button>
              {open && (
                <div className="absolute right-0 mt-2 w-52 overflow-hidden rounded-xl border border-ink/10 bg-white py-1 shadow-card" onMouseLeave={() => setOpen(false)}>
                  <p className="px-4 py-2 text-xs text-ink-faint">{user.email}</p>
                  {!user.phoneVerified && <Link href="/account/phone" className="block px-4 py-2 font-semibold text-amber-800 hover:bg-brand-50">Verify your phone</Link>}
                  <Link href="/account/vehicles" className="block px-4 py-2 hover:bg-brand-50">My vehicles</Link>
                  <Link href="/account/bookings" className="block px-4 py-2 hover:bg-brand-50">My bookings</Link>
                  {isHost && <Link href="/host/wallet" className="block px-4 py-2 hover:bg-brand-50">Earnings</Link>}
                  <button onClick={() => { setOpen(false); logout(); }} className="block w-full px-4 py-2 text-left hover:bg-brand-50">Sign out</button>
                </div>
              )}
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <Link href="/login" className="btn-secondary">Sign in</Link>
              <Link href="/signup" className="btn-primary">Sign up</Link>
            </div>
          )}
        </nav>
        <Link href={user ? '/account/bookings' : '/login'} className="btn-secondary md:hidden">{user ? 'My bookings' : 'Sign in'}</Link>
      </div>
    </header>
  );
}
