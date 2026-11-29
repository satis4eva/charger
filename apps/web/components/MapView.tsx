'use client';

import type { ChargerCard, PublicChargerCard } from '@charger/api-client';
import { AdvancedMarker, APIProvider, Map, useMap } from '@vis.gl/react-google-maps';
import { useEffect } from 'react';

const KEY = process.env.NEXT_PUBLIC_GOOGLE_MAPS_KEY ?? '';
const MAP_ID = process.env.NEXT_PUBLIC_GOOGLE_MAP_ID || 'DEMO_MAP_ID';

function Recenter({ center }: { center: { lat: number; lng: number } }) {
  const map = useMap();
  useEffect(() => {
    map?.panTo(center);
  }, [map, center]);
  return null;
}

export function MapView({
  center,
  chargers,
  publicChargers = [],
  selectedId,
  onSelect,
  onMoved,
}: {
  center: { lat: number; lng: number };
  chargers: ChargerCard[];
  publicChargers?: PublicChargerCard[];
  selectedId?: string;
  onSelect: (id: string) => void;
  onMoved?: (c: { lat: number; lng: number }) => void;
}) {
  if (!KEY) {
    return (
      <div className="flex h-full items-center justify-center rounded-2xl bg-brand-50 p-6 text-center text-sm text-brand-800">
        Add NEXT_PUBLIC_GOOGLE_MAPS_KEY to show the map. The list still works.
      </div>
    );
  }
  return (
    <APIProvider apiKey={KEY}>
      <Map
        mapId={MAP_ID}
        defaultCenter={center}
        defaultZoom={13}
        gestureHandling="greedy"
        disableDefaultUI
        zoomControl
        className="h-full w-full overflow-hidden rounded-2xl"
        onIdle={(e) => {
          const c = e.map.getCenter();
          if (c && onMoved) onMoved({ lat: c.lat(), lng: c.lng() });
        }}
      >
        <Recenter center={center} />
        {publicChargers.map((c) => (
          <AdvancedMarker key={c.id} position={{ lat: c.lat, lng: c.lng }} onClick={() => onSelect(c.id)} zIndex={c.id === selectedId ? 10 : 0} title={c.name}>
            <span
              className={`flex items-center gap-0.5 rounded-full border px-1.5 py-0.5 text-[11px] font-bold shadow-card ${c.id === selectedId ? 'border-sky-900 bg-sky-900 text-white' : 'border-sky-200 bg-sky-50 text-sky-800'}`}
            >
              ⚡{c.maxPowerKw ? Math.round(c.maxPowerKw) : ''}
            </span>
          </AdvancedMarker>
        ))}
        {chargers.map((c) => (
          <AdvancedMarker key={c.id} position={{ lat: c.lat, lng: c.lng }} onClick={() => onSelect(c.id)} zIndex={c.id === selectedId ? 10 : 1}>
            <span
              className={`rounded-full px-2.5 py-1 text-xs font-bold shadow-card ${c.id === selectedId ? 'bg-ink text-white' : 'bg-white text-brand-800'}`}
            >
              {c.pricing ? `${c.pricing.pricePence}p` : '⚡'}
            </span>
          </AdvancedMarker>
        ))}
      </Map>
    </APIProvider>
  );
}
