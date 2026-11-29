'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { ErrorNote } from '@/components/ui';
import { api } from '@/lib/api';

function LoginInner() {
  const router = useRouter();
  const next = useSearchParams().get('next') ?? '/find';
  const [mode, setMode] = useState<'email' | 'phone'>('email');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [codeSent, setCodeSent] = useState(false);
  const [error, setError] = useState<unknown>();
  const [busy, setBusy] = useState(false);

  async function run(fn: () => Promise<unknown>, done = true) {
    setBusy(true);
    setError(undefined);
    try {
      await fn();
      if (done) router.replace(next);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <div className="card p-8">
        <h1 className="text-2xl font-bold">Sign in</h1>
        <div className="mt-4 grid grid-cols-2 rounded-xl bg-brand-50 p-1 text-sm font-semibold">
          {(['email', 'phone'] as const).map((m) => (
            <button key={m} onClick={() => setMode(m)} className={`rounded-lg py-2 ${mode === m ? 'bg-white shadow-card' : 'text-ink-soft'}`}>
              {m === 'email' ? 'Email' : 'Phone code'}
            </button>
          ))}
        </div>

        {mode === 'email' ? (
          <form className="mt-6 space-y-4" onSubmit={(e) => { e.preventDefault(); run(() => api.auth.login(email, password)); }}>
            <label className="block"><span className="label">Email</span><input className="input" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
            <label className="block"><span className="label">Password</span><input className="input" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} /></label>
            <ErrorNote error={error} />
            <button className="btn-primary w-full" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
          </form>
        ) : (
          <form
            className="mt-6 space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (!codeSent) run(async () => { await api.auth.sendOtp(phone); setCodeSent(true); }, false);
              else run(() => api.auth.verifyOtp(phone, code));
            }}
          >
            <label className="block"><span className="label">Mobile number</span><input className="input" type="tel" autoComplete="tel" placeholder="07…" required value={phone} onChange={(e) => setPhone(e.target.value)} /></label>
            {codeSent && (
              <label className="block"><span className="label">6-digit code</span><input className="input tracking-[0.4em]" inputMode="numeric" maxLength={6} required value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} /></label>
            )}
            <ErrorNote error={error} />
            <button className="btn-primary w-full" disabled={busy}>{codeSent ? 'Sign in' : 'Text me a code'}</button>
          </form>
        )}
        <p className="mt-6 text-center text-sm text-ink-soft">
          New to EVShare? <Link href={`/signup?next=${encodeURIComponent(next)}`} className="font-semibold text-brand-700">Create an account</Link>
        </p>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return <Suspense><LoginInner /></Suspense>;
}
