import type { MetadataRoute } from 'next';

const SITE = process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000';
const TOWNS = ['london', 'croydon', 'manchester', 'birmingham', 'leeds', 'bristol', 'brighton', 'glasgow', 'liverpool', 'sheffield', 'nottingham', 'leicester', 'edinburgh', 'cardiff', 'reading', 'milton-keynes'];

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: SITE, changeFrequency: 'weekly', priority: 1 },
    { url: `${SITE}/find`, changeFrequency: 'daily', priority: 0.9 },
    { url: `${SITE}/host`, changeFrequency: 'monthly', priority: 0.8 },
    { url: `${SITE}/help`, changeFrequency: 'monthly', priority: 0.5 },
    ...TOWNS.map((t) => ({ url: `${SITE}/ev-charging/${t}`, changeFrequency: 'daily' as const, priority: 0.7 })),
  ];
}
