import type { MetadataRoute } from 'next';
import { GUIDES } from '@/lib/guides';
import { fetchPublic } from '@/lib/server-api';

const SITE = process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000';
const TOWNS = ['london', 'croydon', 'manchester', 'birmingham', 'leeds', 'bristol', 'brighton', 'glasgow', 'liverpool', 'sheffield', 'nottingham', 'leicester', 'edinburgh', 'cardiff', 'reading', 'milton-keynes'];

export const revalidate = 86_400;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [regions, areas] = await Promise.all([
    fetchPublic<Array<{ slug: string }>>('/regions'),
    fetchPublic<Array<{ slug: string }>>('/areas'),
  ]);
  const towns = new Set([...TOWNS, ...(areas ?? []).map((a) => a.slug)]);
  return [
    { url: SITE, changeFrequency: 'weekly', priority: 1 },
    { url: `${SITE}/find`, changeFrequency: 'daily', priority: 0.9 },
    { url: `${SITE}/host`, changeFrequency: 'monthly', priority: 0.8 },
    { url: `${SITE}/public-charging`, changeFrequency: 'daily', priority: 0.8 },
    { url: `${SITE}/guides`, changeFrequency: 'monthly', priority: 0.6 },
    { url: `${SITE}/community-map`, changeFrequency: 'daily', priority: 0.7 },
    { url: `${SITE}/smart-chargers`, changeFrequency: 'monthly', priority: 0.6 },
    { url: `${SITE}/help`, changeFrequency: 'monthly', priority: 0.5 },
    { url: `${SITE}/team`, changeFrequency: 'monthly', priority: 0.4 },
    { url: `${SITE}/investors`, changeFrequency: 'monthly', priority: 0.4 },
    ...GUIDES.map((g) => ({ url: `${SITE}/guides/${g.slug}`, changeFrequency: 'monthly' as const, priority: 0.6 })),
    ...(regions ?? []).map((r) => ({ url: `${SITE}/public-charging/${r.slug}`, changeFrequency: 'weekly' as const, priority: 0.6 })),
    ...[...towns].map((t) => ({ url: `${SITE}/ev-charging/${t}`, changeFrequency: 'daily' as const, priority: 0.7 })),
  ];
}
