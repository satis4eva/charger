'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { ErrorNote } from '@/components/ui';
import { api } from '@/lib/api';

function SignupInner() {
  const router = useRouter();
  const params = useSearchParams();
  const asHost = params.get('host') === '1';
  const next = params.get('next') ?? (asHost ? '/host/chargers/new' : '/account/vehicles');
  const [form, setForm] = useState({ firstName: '', lastName: '', email: '', phone: '', password: '', terms: false });
  const [error, setError] = useState<unknown>();
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });

  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <div className="card p-8">
        <h1 className="text-2xl font-bold">{asHost ? 'Start hosting' : 'Create your account'}</h1>
        <p className="mt-1 text-sm text-ink-soft">One account to charge your car and share your charger.</p>
        <form
          className="mt-6 space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setError(undefined);
            try {
              await api.auth.register({ firstName: form.firstName, lastName: form.lastName, email: form.email, password: form.password, phone: form.phone || undefined, asHost, referralCode: params.get('ref') ?? undefined });
              router.replace(next);
            } catch (err) {
              setError(err);
            } finally {
              setBusy(false);
            }
          }}
        >
          <div className="grid grid-cols-2 gap-3">
            <label><span className="label">First name</span><input className="input" required autoComplete="given-name" value={form.firstName} onChange={set('firstName')} /></label>
            <label><span className="label">Last name</span><input className="input" required autoComplete="family-name" value={form.lastName} onChange={set('lastName')} /></label>
          </div>
          <label className="block"><span className="label">Email</span><input className="input" type="email" required autoComplete="email" value={form.email} onChange={set('email')} /></label>
          <label className="block"><span className="label">Mobile number</span><input className="input" type="tel" autoComplete="tel" placeholder="07…" value={form.phone} onChange={set('phone')} /><span className="hint">For booking alerts. We never show it to other users.</span></label>
          <label className="block"><span className="label">Password</span><input className="input" type="password" required minLength={8} autoComplete="new-password" value={form.password} onChange={set('password')} /><span className="hint">At least 8 characters.</span></label>
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" required checked={form.terms} onChange={set('terms')} className="mt-1 accent-brand-700" />
            <span>I agree to the <Link href="/terms" className="text-brand-700 underline">Terms</Link> and <Link href="/privacy" className="text-brand-700 underline">Privacy policy</Link>.</span>
          </label>
          <ErrorNote error={error} />
          <button className="btn-primary w-full" disabled={busy}>{busy ? 'Creating account…' : 'Create account'}</button>
        </form>
        <p className="mt-6 text-center text-sm text-ink-soft">Already have an account? <Link href={`/login?next=${encodeURIComponent(next)}`} className="font-semibold text-brand-700">Sign in</Link></p>
      </div>
    </div>
  );
}

export default function SignupPage() {
  return <Suspense><SignupInner /></Suspense>;
}
