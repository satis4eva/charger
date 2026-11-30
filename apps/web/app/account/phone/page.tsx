'use client';

import { PhoneVerify } from '@/components/PhoneVerify';
import { PageTitle } from '@/components/ui';
import { RequireAuth } from '@/lib/auth';

export default function PhonePage() {
  return (
    <RequireAuth>
      <div className="mx-auto max-w-2xl px-4 py-10">
        <PageTitle title="Your phone number" subtitle="We use it for booking texts and to keep hosts and drivers safe. It’s never shown to other users." />
        <div className="card p-6"><PhoneVerify /></div>
      </div>
    </RequireAuth>
  );
}
