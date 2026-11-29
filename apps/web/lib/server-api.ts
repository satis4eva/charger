import type { ChargerCard, ChargerDetail } from '@charger/api-client';

const API = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';

/** Server-side fetches for public, SEO-friendly pages (cached for 5 minutes). */
export async function fetchCharger(id: string): Promise<ChargerDetail | null> {
  const res = await fetch(`${API}/v1/chargers/${id}`, { next: { revalidate: 300 } });
  return res.ok ? res.json() : null;
}

export async function searchNear(lat: number, lng: number, radiusM = 8000): Promise<ChargerCard[]> {
  const res = await fetch(`${API}/v1/chargers/search?lat=${lat}&lng=${lng}&radiusM=${radiusM}&limit=30`, { next: { revalidate: 300 } });
  return res.ok ? res.json() : [];
}

export async function lookupPlace(query: string): Promise<{ lat: number; lng: number; name: string } | null> {
  const res = await fetch(`https://api.postcodes.io/places?q=${encodeURIComponent(query)}&limit=1`, { next: { revalidate: 86_400 } });
  if (!res.ok) return null;
  const place = (await res.json()).result?.[0];
  return place ? { lat: place.latitude, lng: place.longitude, name: place.name_1 } : null;
}

/** Public charge point data for SEO pages (cached for an hour; the data refreshes nightly). */
export async function fetchPublic<T>(path: string): Promise<T | null> {
  try {
    const res = await fetch(`${API}/v1/public-chargers${path}`, { next: { revalidate: 3600 } });
    return res.ok ? res.json() : null;
  } catch {
    return null;
  }
}
