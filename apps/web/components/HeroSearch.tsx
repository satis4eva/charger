'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';

export function HeroSearch() {
  const router = useRouter();
  const [q, setQ] = useState('');
  return (
    <form
      className="mt-6 flex max-w-md gap-2 rounded-2xl bg-white p-2 shadow-card"
      onSubmit={(e) => {
        e.preventDefault();
        router.push(`/find${q ? `?q=${encodeURIComponent(q)}` : ''}`);
      }}
    >
      <input className="flex-1 rounded-xl px-3 py-2 text-ink outline-none" placeholder="Postcode or town" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Postcode or town" />
      <button className="btn-primary">Search</button>
    </form>
  );
}
