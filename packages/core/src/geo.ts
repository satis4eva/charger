export interface LatLng {
  lat: number;
  lng: number;
}

/** Distance in metres between two points (haversine). */
export function distanceMetres(a: LatLng, b: LatLng): number {
  const R = 6_371_000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export const CHECK_IN_RADIUS_METRES = 100;

export function canCheckIn(driver: LatLng, charger: LatLng, accuracyMetres = 0): boolean {
  return distanceMetres(driver, charger) <= CHECK_IN_RADIUS_METRES + Math.min(accuracyMetres, 50);
}

/**
 * Public listings show a point moved up to ~150 m from the real address,
 * so a host's home isn't pinpointed before a booking is confirmed.
 * Deterministic per charger so the pin doesn't jump around.
 */
export function fuzzLocation(point: LatLng, seed: string): LatLng {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  const angle = ((h >>> 0) % 360) * (Math.PI / 180);
  const dist = 60 + ((h >>> 9) % 90); // 60–150 m
  const dLat = (dist * Math.cos(angle)) / 111_320;
  const dLng = (dist * Math.sin(angle)) / (111_320 * Math.cos((point.lat * Math.PI) / 180));
  return { lat: point.lat + dLat, lng: point.lng + dLng };
}
