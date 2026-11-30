'use client';

import type { ChargingRequest, CommunityMap as MapData, CommunityPoint } from '@charger/api-client';
import { AdvancedMarker, APIProvider, InfoWindow, Map, useMap } from '@vis.gl/react-google-maps';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';

const KEY = process.env.NEXT_PUBLIC_GOOGLE_MAPS_KEY ?? '';
const MAP_ID = process.env.NEXT_PUBLIC_GOOGLE_MAP_ID || 'DEMO_MAP_ID';
const UK = { lat: 54.4, lng: -2.6 };
type Type = 'both' | 'hosts' | 'drivers';

const zoomFor = (miles?: number) => (!miles ? 5.6 : miles <= 5 ? 12 : miles <= 10 ? 11 : miles <= 25 ? 10 : miles <= 60 ? 9 : 8);

function Camera({ center, zoom }: { center: { lat: number; lng: number }; zoom: number }) {
  const map = useMap();
  useEffect(() => {
    if (!map) return;
    map.panTo(center);
    map.setZoom(zoom);
  }, [map, center, zoom]);
  return null;
}

async function geocode(q: string) {
  try {
    const p = await api.chargers.postcode(q);
    return { lat: p.lat, lng: p.lng };
  } catch {
    const res = await fetch(`https://api.postcodes.io/places?q=${encodeURIComponent(q)}&limit=1`).then((r) => r.json()).catch(() => null);
    const place = res?.result?.[0];
    return place ? { lat: place.latitude as number, lng: place.longitude as number } : null;
  }
}

function RequestCard({ onChange }: { onChange: () => void }) {
  const { user } = useAuth();
  const [mine, setMine] = useState<ChargingRequest | null>();
  const [postcode, setPostcode] = useState('');
  const [note, setNote] = useState('');
  const [msg, setMsg] = useState<string>();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (user) api.community.myRequest().then((r) => setMine(r.request)).catch(() => setMine(null));
  }, [user]);

  if (!user) {
    return (
      <p className="mt-2 text-sm text-ink-soft">
        <Link href="/signup?next=/community-map" className="font-semibold text-brand-700">Create a free account</Link> or{' '}
        <Link href="/login?next=/community-map" className="font-semibold text-brand-700">sign in</Link> to add yourself. Hosts nearby will see there’s demand.
      </p>
    );
  }
  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(undefined);
    setMsg(undefined);
    try {
      await fn();
      onChange();
    } catch (e) {
      setError((e as { message?: string }).message ?? 'Something went wrong.');
    } finally {
      setBusy(false);
    }
  };

  if (mine) {
    return (
      <div className="mt-3 space-y-2 text-sm">
        <p>You’re on the map near <strong>{mine.area ?? mine.postcode}</strong>{mine.note ? ` — “${mine.note}”` : ''}.</p>
        {msg && <p className="text-brand-800">{msg}</p>}
        <button className="btn-secondary" disabled={busy} onClick={() => run(async () => { await api.community.removeRequest(); setMine(null); })}>Remove me from the map</button>
      </div>
    );
  }
  return (
    <form
      className="mt-3 space-y-2"
      onSubmit={(e) => {
        e.preventDefault();
        run(async () => {
          const r = await api.community.setRequest({ postcode, note: note || undefined });
          setMine(r);
          setMsg(r.nearbyHosts ? `Good news: ${r.nearbyHosts} host${r.nearbyHosts === 1 ? '' : 's'} within 2 miles. Search the map to book.` : 'Added. We’ll let hosts near you know there’s demand.');
        });
      }}
    >
      <div className="flex flex-wrap gap-2">
        <input className="input max-w-[11rem]" placeholder="Your postcode" required value={postcode} onChange={(e) => setPostcode(e.target.value)} />
        <input className="input min-w-[12rem] flex-1" placeholder="Optional note, e.g. “Overnight, weekdays”" maxLength={140} value={note} onChange={(e) => setNote(e.target.value)} />
      </div>
      <button className="btn-primary" disabled={busy}>{busy ? 'Adding…' : 'Add me to the map'}</button>
      <p className="text-xs text-ink-faint">Only an approximate area (about 1 km) is shown. Your name and postcode stay private. Remove yourself any time.</p>
      {error && <p className="text-sm text-red-700">{error}</p>}
    </form>
  );
}

export function CommunityMap() {
  const [type, setType] = useState<Type>('both');
  const [place, setPlace] = useState('');
  const [miles, setMiles] = useState('');
  const [center, setCenter] = useState(UK);
  const [zoom, setZoom] = useState(zoomFor());
  const [data, setData] = useState<MapData>({ hosts: 0, drivers: 0, points: [] });
  const [selected, setSelected] = useState<CommunityPoint>();
  const [error, setError] = useState<string>();
  const [query, setQuery] = useState<{ type: Type; lat?: number; lng?: number; miles?: number }>({ type: 'both' });

  const load = useCallback(() => {
    api.community.map(query).then(setData).catch(() => setError('Couldn’t load the map. Try again in a moment.'));
  }, [query]);
  useEffect(load, [load]);

  const apply = async () => {
    setError(undefined);
    setSelected(undefined);
    const m = Number(miles) || undefined;
    if (place.trim()) {
      const at = await geocode(place.trim());
      if (!at) return setError('We couldn’t find that place. Try a postcode.');
      setCenter(at);
      setZoom(zoomFor(m ?? 10));
      setQuery({ type, ...at, miles: m ?? 10 });
    } else {
      setCenter(UK);
      setZoom(zoomFor());
      setQuery({ type });
    }
  };
  const reset = () => {
    setType('both');
    setPlace('');
    setMiles('');
    setCenter(UK);
    setZoom(zoomFor());
    setSelected(undefined);
    setQuery({ type: 'both' });
  };

  return (
    <div>
      <form
        className="card grid gap-2 p-3 md:grid-cols-[1fr_1fr_10rem_auto_auto]"
        onSubmit={(e) => {
          e.preventDefault();
          apply();
        }}
      >
        <select className="input" value={type} onChange={(e) => setType(e.target.value as Type)} aria-label="Who to show">
          <option value="both">Hosts and drivers</option>
          <option value="hosts">Hosts only</option>
          <option value="drivers">Drivers only</option>
        </select>
        <input className="input" placeholder="Town or postcode" value={place} onChange={(e) => setPlace(e.target.value)} />
        <input className="input" type="number" min={1} max={200} placeholder="Distance (miles)" value={miles} onChange={(e) => setMiles(e.target.value)} />
        <button className="btn-primary">Apply</button>
        <button type="button" className="btn-secondary" onClick={reset}>Reset</button>
      </form>
      <div className="mt-3 flex flex-wrap items-center gap-4 text-sm">
        <span className="flex items-center gap-1.5"><span className="flex h-6 w-6 items-center justify-center rounded-full bg-brand-700 text-xs text-white">⚡</span>{data.hosts} host{data.hosts === 1 ? '' : 's'}</span>
        <span className="flex items-center gap-1.5"><span className="flex h-6 w-6 items-center justify-center rounded-full bg-amber-500 text-xs">🚗</span>{data.drivers} driver{data.drivers === 1 ? '' : 's'} looking for charging</span>
        {error && <span className="text-red-700">{error}</span>}
      </div>

      <div className="mt-3 h-[65vh] min-h-[420px]">
        {KEY ? (
          <APIProvider apiKey={KEY}>
            <Map mapId={MAP_ID} defaultCenter={UK} defaultZoom={zoomFor()} gestureHandling="greedy" disableDefaultUI zoomControl fullscreenControl className="h-full w-full overflow-hidden rounded-2xl" onClick={() => setSelected(undefined)}>
              <Camera center={center} zoom={zoom} />
              {data.points.map((p) => (
                <AdvancedMarker key={p.id} position={{ lat: p.lat, lng: p.lng }} onClick={() => setSelected(p)} title={p.label} zIndex={p.kind === 'host' ? 2 : 1}>
                  <span className={`flex h-7 w-7 items-center justify-center rounded-full border-2 border-white text-sm shadow-card ${p.kind === 'host' ? 'bg-brand-700 text-white' : 'bg-amber-500'}`}>
                    {p.kind === 'host' ? '⚡' : '🚗'}
                  </span>
                </AdvancedMarker>
              ))}
              {selected && (
                <InfoWindow position={{ lat: selected.lat, lng: selected.lng }} onCloseClick={() => setSelected(undefined)} pixelOffset={[0, -30]}>
                  <div className="max-w-[220px] text-sm">
                    <p className="font-semibold">{selected.label}</p>
                    <p className="mt-0.5 text-ink-soft">{selected.detail}</p>
                    {selected.chargerId ? (
                      <Link href={`/chargers/${selected.chargerId}`} className="mt-1 inline-block font-semibold text-brand-700">View and book →</Link>
                    ) : (
                      <Link href="/host" className="mt-1 inline-block font-semibold text-brand-700">Got a charger nearby? Host →</Link>
                    )}
                  </div>
                </InfoWindow>
              )}
            </Map>
          </APIProvider>
        ) : (
          <div className="flex h-full items-center justify-center rounded-2xl bg-brand-50 text-sm text-brand-800">The map needs a Google Maps key.</div>
        )}
      </div>
      <p className="mt-2 text-xs text-ink-faint">Locations are approximate (to about 1 km) to protect privacy. Exact addresses are shared only after a booking is confirmed.</p>

      <div className="mt-8 grid gap-4 md:grid-cols-2">
        <section className="card p-5">
          <h2 className="font-semibold">Looking for charging?</h2>
          <p className="mt-1 text-sm text-ink-soft">Add yourself to the map so hosts near you know there’s demand. It’s free and you can remove yourself any time.</p>
          <RequestCard onChange={load} />
        </section>
        <section className="card p-5">
          <h2 className="font-semibold">Got a home charger?</h2>
          <p className="mt-1 text-sm text-ink-soft">See drivers near you on the map, then list your charger. You set the price and the hours, and earn from the time it would sit idle.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Link href="/host" className="btn-primary">Share your charger</Link>
            <button type="button" className="btn-secondary" onClick={() => { setType('drivers'); setQuery((q) => ({ ...q, type: 'drivers' })); }}>Show drivers only</button>
          </div>
        </section>
      </div>
    </div>
  );
}
