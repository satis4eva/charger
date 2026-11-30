'use client';

import type { ChargerCard, PublicChargerCard } from '@charger/api-client';
import { CONNECTORS, type Connector } from '@charger/core';
import { CONNECTOR_LABEL, PUBLIC_DATA_ATTRIBUTION } from '@charger/api-client';
import clsx from 'clsx';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { ChargerListItem } from '@/components/ChargerListItem';
import { MapView } from '@/components/MapView';
import { PublicChargerListItem } from '@/components/PublicChargerListItem';
import { Empty, ErrorNote } from '@/components/ui';
import { api } from '@/lib/api';

const LONDON = { lat: 51.5072, lng: -0.1276 };

type Show = 'all' | 'neighbour' | 'public';
const SHOW_LABEL: Record<Show, string> = { all: 'All chargers', neighbour: 'Neighbours', public: 'Public' };

function FindInner() {
  const params = useSearchParams();
  const [center, setCenter] = useState(LONDON);
  const [query, setQuery] = useState(params.get('q') ?? '');
  const [show, setShow] = useState<Show>((['all', 'neighbour', 'public'] as const).find((s) => s === params.get('show')) ?? 'all');
  const [results, setResults] = useState<ChargerCard[]>([]);
  const [publicResults, setPublicResults] = useState<PublicChargerCard[]>([]);
  const [selected, setSelected] = useState<string>();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<unknown>();
  const [filters, setFilters] = useState<{ connector?: Connector; instantOnly?: boolean; minPowerKw?: number; maxPricePence?: number }>({});
  const debounce = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const search = useCallback(
    async (c: { lat: number; lng: number }) => {
      setLoading(true);
      setError(undefined);
      try {
        const [mine, pub] = await Promise.all([
          show === 'public' ? Promise.resolve([]) : api.chargers.search({ ...c, radiusM: 8000, ...filters }),
          // Public points don't have EVShare prices or Instant Book, so those filters hide them.
          show === 'neighbour' || filters.instantOnly || filters.maxPricePence
            ? Promise.resolve([])
            : api.publicChargers.search({ ...c, radiusM: 5000, connector: filters.connector, minPowerKw: filters.minPowerKw, limit: 150 }).catch(() => []),
        ]);
        setResults(mine);
        setPublicResults(pub);
      } catch (e) {
        setError(e);
      } finally {
        setLoading(false);
      }
    },
    [filters, show],
  );

  const goTo = useCallback(async (q: string) => {
    if (!q.trim()) return;
    try {
      const p = await api.chargers.postcode(q);
      setCenter({ lat: p.lat, lng: p.lng });
    } catch {
      const res = await fetch(`https://api.postcodes.io/places?q=${encodeURIComponent(q)}&limit=1`).then((r) => r.json()).catch(() => null);
      const place = res?.result?.[0];
      if (place) setCenter({ lat: place.latitude, lng: place.longitude });
      else setError(new Error('We couldn’t find that place. Try a postcode.'));
    }
  }, []);

  useEffect(() => {
    const lat = Number(params.get('lat'));
    const lng = Number(params.get('lng'));
    if (lat && lng) setCenter({ lat, lng });
    else if (params.get('q')) goTo(params.get('q')!);
    else navigator.geolocation?.getCurrentPosition((pos) => setCenter({ lat: pos.coords.latitude, lng: pos.coords.longitude }), () => undefined, { timeout: 5000 });
  }, [params, goTo]);

  useEffect(() => {
    search(center);
  }, [center, search]);

  const nearMe = () =>
    navigator.geolocation?.getCurrentPosition(
      (pos) => setCenter({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      () => setError(new Error('Allow location access in your browser to use “Near me”.')),
      { timeout: 8000 },
    );

  const total = results.length + publicResults.length;

  return (
    <div className="mx-auto grid max-w-7xl gap-4 px-4 py-6 lg:h-[calc(100vh-4rem)] lg:grid-cols-[440px_1fr]">
      <div className="flex min-h-0 flex-col">
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            goTo(query);
          }}
        >
          <input className="input" placeholder="Postcode or town" value={query} onChange={(e) => setQuery(e.target.value)} />
          <button className="btn-primary">Search</button>
          <button type="button" onClick={nearMe} className="btn-secondary whitespace-nowrap" title="Use my location">Near me</button>
        </form>
        <div className="mt-3 inline-flex self-start rounded-xl border border-ink/15 bg-white p-0.5 text-sm" role="tablist" aria-label="Which chargers to show">
          {(Object.keys(SHOW_LABEL) as Show[]).map((k) => (
            <button
              key={k}
              role="tab"
              aria-selected={show === k}
              onClick={() => setShow(k)}
              className={clsx('rounded-lg px-3 py-1.5 font-medium', show === k ? 'bg-brand-700 text-white' : 'text-ink-soft hover:text-ink')}
            >
              {SHOW_LABEL[k]}
            </button>
          ))}
        </div>
        <div className="mt-3 flex flex-wrap gap-2 text-sm">
          <select className="input w-auto py-1.5" value={filters.connector ?? ''} onChange={(e) => setFilters({ ...filters, connector: (e.target.value || undefined) as Connector })}>
            <option value="">Any connector</option>
            {CONNECTORS.map((c) => <option key={c} value={c}>{CONNECTOR_LABEL[c]}</option>)}
          </select>
          <select className="input w-auto py-1.5" value={filters.minPowerKw ?? ''} onChange={(e) => setFilters({ ...filters, minPowerKw: Number(e.target.value) || undefined })}>
            <option value="">Any speed</option>
            <option value="7">7 kW+</option>
            <option value="22">22 kW+</option>
            <option value="50">Rapid 50 kW+</option>
            <option value="100">Ultra 100 kW+</option>
          </select>
          {show !== 'public' && (
            <>
              <select className="input w-auto py-1.5" value={filters.maxPricePence ?? ''} onChange={(e) => setFilters({ ...filters, maxPricePence: Number(e.target.value) || undefined })}>
                <option value="">Any price</option>
                <option value="35">Under 35p/kWh</option>
                <option value="45">Under 45p/kWh</option>
                <option value="55">Under 55p/kWh</option>
              </select>
              <label className="flex items-center gap-2 rounded-xl border border-ink/15 bg-white px-3">
                <input type="checkbox" checked={!!filters.instantOnly} onChange={(e) => setFilters({ ...filters, instantOnly: e.target.checked || undefined })} className="accent-brand-700" />
                Instant Book
              </label>
            </>
          )}
        </div>
        <p className="mt-3 text-sm text-ink-soft">
          {loading
            ? 'Searching…'
            : `${results.length} neighbour charger${results.length === 1 ? '' : 's'} · ${publicResults.length} public charge point${publicResults.length === 1 ? '' : 's'}`}
        </p>
        <div className="mt-2 flex-1 space-y-3 overflow-y-auto pb-6 pr-1">
          <ErrorNote error={error} />
          {!loading && !total && !error && (
            <Empty title="No chargers here yet">
              Try a wider area, or <Link href="/community-map" className="font-semibold text-brand-700">add yourself to the community map</Link> so hosts near you know there’s demand.
            </Empty>
          )}
          {results.length > 0 && show !== 'neighbour' && <h2 className="pt-1 text-xs font-semibold uppercase tracking-wide text-ink-faint">Book a neighbour’s charger</h2>}
          {results.map((c) => (
            <ChargerListItem key={c.id} c={c} selected={c.id === selected} onHover={() => setSelected(c.id)} />
          ))}
          {publicResults.length > 0 && show !== 'public' && <h2 className="pt-3 text-xs font-semibold uppercase tracking-wide text-ink-faint">Public charge points</h2>}
          {publicResults.map((c) => (
            <PublicChargerListItem key={c.id} c={c} selected={c.id === selected} onHover={() => setSelected(c.id)} />
          ))}
          {publicResults.length > 0 && (
            <p className="pt-2 text-xs text-ink-faint">
              {PUBLIC_DATA_ATTRIBUTION}. <Link href="/public-charging#data" className="underline">About this data</Link>
            </p>
          )}
        </div>
      </div>
      <div className="h-80 lg:h-auto">
        <MapView
          center={center}
          chargers={results}
          publicChargers={publicResults}
          selectedId={selected}
          onSelect={setSelected}
          onMoved={(c) => {
            clearTimeout(debounce.current);
            debounce.current = setTimeout(() => {
              if (Math.abs(c.lat - center.lat) > 0.01 || Math.abs(c.lng - center.lng) > 0.01) search(c);
            }, 600);
          }}
        />
      </div>
    </div>
  );
}

export default function FindPage() {
  return (
    <Suspense>
      <FindInner />
    </Suspense>
  );
}
