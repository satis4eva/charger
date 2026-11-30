'use client';

import { useState } from 'react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';

/** Send a code to a mobile number and confirm it. Updates the signed-in user when done. */
export function PhoneVerify({ onDone }: { onDone?: () => void }) {
  const { user, reload } = useAuth();
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  if (user?.phoneVerified) return <p className="text-sm font-medium text-brand-800">✓ Your phone number {user.phone} is verified.</p>;

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setError(undefined);
    try {
      await fn();
    } catch (e) {
      setError((e as { message?: string }).message ?? 'Something went wrong.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (!sent) run(async () => { await api.auth.sendPhoneCode(phone); setSent(true); });
        else run(async () => { await api.auth.verifyPhone(phone, code.trim()); await reload(); onDone?.(); });
      }}
    >
      <div className="flex flex-wrap gap-2">
        <input className="input max-w-xs" type="tel" autoComplete="tel" placeholder="Mobile number, e.g. 07…" required value={phone} onChange={(e) => { setPhone(e.target.value); setSent(false); }} />
        {sent && (
          <input className="input max-w-[10rem] tracking-widest" inputMode="numeric" autoComplete="one-time-code" placeholder="6-digit code" required maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} />
        )}
        <button className="btn-primary" disabled={busy}>{busy ? 'Please wait…' : sent ? 'Verify' : 'Text me a code'}</button>
      </div>
      {sent && !error && (
        <p className="text-sm text-ink-soft">
          We’ve sent a code to {phone}. It expires in 10 minutes.{' '}
          <button type="button" className="font-semibold text-brand-700 underline" onClick={() => run(() => api.auth.sendPhoneCode(phone))}>Send again</button>
        </p>
      )}
      {error && <p className="text-sm text-red-700" role="alert">{error}</p>}
    </form>
  );
}
