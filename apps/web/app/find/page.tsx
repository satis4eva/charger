'use client';

import type { ChargerCard } from '@charger/api-client';
import { CONNECTORS, type Connector } from '@charger/core';
import { CONNECTOR_LABEL } from '@charger/api-client';
import { useSearchParams } from 'next/navigation';
import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { ChargerListItem } from '@/components/ChargerListItem';
import { MapView } from '@/components/MapView';
import { Empty, ErrorNote } from '@/components/ui';
import { api } from '@/lib/api';

const LONDON = { lat: 51.5072, lng: -0.1276 };

function FindInner() {
  const params = useSearchParams();
  const [center, setCenter] = useState(LONDON);
  const [query, setQuery] = useState(params.get('q') ?? '');
  const [results, setResults] = useState<ChargerCard[]>([]);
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
        setResults(await api.chargers.search({ ...c, radiusM: 8000, ...filters }));
      } catch (e) {
        setError(e);
      } finally {
        setLoading(false);
      }
    },
    [filters],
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
    if (params.get('q')) goTo(params.get('q')!);
    else navigator.geolocation?.getCurrentPosition((pos) => setCenter({ lat: pos.coords.latitude, lng: pos.coords.longitude }), () => undefined, { timeout: 5000 });
  }, [params, goTo]);

  useEffect(() => {
    search(center);
  }, [center, search]);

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
        </form>
        <div className="mt-3 flex flex-wrap gap-2 text-sm">
          <select className="input w-auto py-1.5" value={filters.connector ?? ''} onChange={(e) => setFilters({ ...filters, connector: (e.target.value || undefined) as Connector })}>
            <option value="">Any connector</option>
            {CONNECTORS.map((c) => <option key={c} value={c}>{CONNECTOR_LABEL[c]}</option>)}
          </select>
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
          <label className="flex items-center gap-2 rounded-xl border border-ink/15 bg-white px-3">
            <input type="checkbox" checked={filters.minPowerKw === 11} onChange={(e) => setFilters({ ...filters, minPowerKw: e.target.checked ? 11 : undefined })} className="accent-brand-700" />
            11 kW+
          </label>
        </div>
        <p className="mt-3 text-sm text-ink-soft">{loading ? 'Searching…' : `${results.length} charger${results.length === 1 ? '' : 's'} nearby`}</p>
        <div className="mt-2 flex-1 space-y-3 overflow-y-auto pb-6 pr-1">
          <ErrorNote error={error} />
          {!loading && !results.length && !error && (
            <Empty title="No chargers here yet">Try a wider area, or tell your neighbours with chargers about Charger.</Empty>
          )}
          {results.map((c) => (
            <ChargerListItem key={c.id} c={c} selected={c.id === selected} onHover={() => setSelected(c.id)} />
          ))}
        </div>
      </div>
      <div className="h-80 lg:h-auto">
        <MapView
          center={center}
          chargers={results}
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
