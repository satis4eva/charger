'use client';

import { useState } from 'react';
import { api } from '@/lib/api';
import { ErrorNote } from './ui';

const TAGS = {
  host: ['Easy to find', 'Clear instructions', 'Friendly host', 'Charger worked well', 'Good value', 'Safe parking'],
  driver: ['On time', 'Left on time', 'Polite', 'Followed house rules', 'Good communication'],
};

export function ReviewForm({ bookingId, aboutHost, onDone }: { bookingId: string; aboutHost: boolean; onDone: () => void }) {
  const [stars, setStars] = useState(0);
  const [tags, setTags] = useState<string[]>([]);
  const [text, setText] = useState('');
  const [error, setError] = useState<unknown>();
  const options = aboutHost ? TAGS.host : TAGS.driver;

  return (
    <div className="card p-6">
      <h2 className="font-semibold">How was it? Rate the {aboutHost ? 'host' : 'driver'}</h2>
      <div className="mt-3 flex gap-1 text-3xl">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} onClick={() => setStars(n)} className={n <= stars ? 'text-spark' : 'text-ink/15'} aria-label={`${n} stars`}>★</button>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {options.map((t) => (
          <button key={t} onClick={() => setTags(tags.includes(t) ? tags.filter((x) => x !== t) : [...tags, t])} className={`rounded-full px-3 py-1 text-xs font-medium ${tags.includes(t) ? 'bg-brand-700 text-white' : 'bg-brand-50 text-brand-800'}`}>
            {t}
          </button>
        ))}
      </div>
      <textarea className="input mt-3" rows={3} placeholder="Anything to add? (optional)" value={text} onChange={(e) => setText(e.target.value)} />
      <ErrorNote error={error} />
      <button
        className="btn-primary mt-3"
        disabled={!stars}
        onClick={async () => {
          try {
            await api.bookings.review(bookingId, { stars, tags, text: text || undefined });
            onDone();
          } catch (e) {
            setError(e);
          }
        }}
      >
        Submit review
      </button>
    </div>
  );
}
