'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';

const SUPPORT_EMAIL = 'support@dbsgroup.io';

/** Delete an EVShare account. Public page (Google Play requires a web link for account deletion). */
export default function DeleteAccountPage() {
  const { user, logout } = useAuth();
  const router = useRouter();
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  return (
    <div className="mx-auto max-w-2xl px-4 py-12">
      <h1 className="text-3xl font-bold">Delete your EVShare account</h1>
      <div className="mt-4 space-y-3 text-sm leading-relaxed text-ink-soft">
        <p>Deleting your account removes your name, email address, phone number and photo straight away, takes down any chargers you host and signs you out on every device.</p>
        <p>Records of bookings and payments are kept for 6 years after the end of the financial year, because tax and accounting law requires it. They are then deleted. See our <Link href="/privacy" className="text-brand-700 underline">privacy policy</Link> for details.</p>
        <p>Please finish or cancel any active bookings first. Hosts should withdraw their wallet balance before deleting.</p>
      </div>

      {user ? (
        <div className="card mt-8 space-y-3 p-6">
          <p className="text-sm">Signed in as <strong>{user.email}</strong>. Type <strong>DELETE</strong> to confirm.</p>
          <input className="input max-w-xs" value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder="DELETE" aria-label="Type DELETE to confirm" />
          <div>
            <button
              className="btn-primary bg-red-700 hover:bg-red-800"
              disabled={busy || confirm.trim() !== 'DELETE'}
              onClick={async () => {
                setBusy(true);
                setError(undefined);
                try {
                  await api.me.deleteAccount();
                  await logout();
                  router.replace('/?deleted=1');
                } catch (e) {
                  setError((e as { message?: string }).message ?? 'Something went wrong. Please try again.');
                  setBusy(false);
                }
              }}
            >
              {busy ? 'Deleting…' : 'Delete my account permanently'}
            </button>
          </div>
          {error && <p className="text-sm text-red-700">{error}</p>}
        </div>
      ) : (
        <div className="card mt-8 space-y-2 p-6 text-sm">
          <p><Link href="/login?next=/account/delete" className="font-semibold text-brand-700">Sign in</Link> to delete your account here, or delete it in the app under Account.</p>
          <p>Can’t sign in? Email <a href={`mailto:${SUPPORT_EMAIL}?subject=Delete my EVShare account`} className="text-brand-700 underline">{SUPPORT_EMAIL}</a> from the address on your account and we’ll delete it within 30 days.</p>
        </div>
      )}
    </div>
  );
}
