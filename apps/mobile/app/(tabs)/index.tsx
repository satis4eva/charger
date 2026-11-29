import { priceLabel, speedLabel, type ChargerCard, type PublicChargerCard } from '@charger/api-client';
import Constants from 'expo-constants';
import * as Location from 'expo-location';
import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Image, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import MapView, { Marker, PROVIDER_GOOGLE, type Region } from 'react-native-maps';
import { SafeAreaView } from 'react-native-safe-area-context';
import { api } from '@/lib/api';
import { colors, s } from '@/lib/theme';

/** The Android Google map needs an API key in the build; without one it crashes, so show a list. */
const MAP_AVAILABLE = Platform.OS !== 'android' || Boolean(Constants.expoConfig?.extra?.hasAndroidMapsKey);

const LONDON: Region = { latitude: 51.5072, longitude: -0.1276, latitudeDelta: 0.08, longitudeDelta: 0.08 };
const PUBLIC_BLUE = '#075985';
const PUBLIC_SOFT = '#f0f9ff';

type Show = 'all' | 'neighbour' | 'public';
type Item = { kind: 'neighbour'; c: ChargerCard } | { kind: 'public'; c: PublicChargerCard };

function distance(m?: number) {
  if (m === undefined) return '';
  return m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1609.34).toFixed(1)} mi`;
}

const open = (i: Item) => router.push(i.kind === 'neighbour' ? `/charger/${i.c.id}` : `/public/${i.c.id}`);

function ItemCard({ i, wide }: { i: Item; wide?: boolean }) {
  if (i.kind === 'neighbour') {
    const c = i.c;
    return (
      <Pressable onPress={() => open(i)} style={[s.card, wide ? { flexDirection: 'row', gap: 12 } : { width: 230, padding: 12 }]}>
        {wide && c.photos[0] ? <Image source={{ uri: c.photos[0] }} style={{ width: 72, height: 72, borderRadius: 12 }} /> : null}
        <View style={{ flex: wide ? 1 : undefined }}>
          <Text style={{ fontWeight: '700' }} numberOfLines={1}>{c.title}</Text>
          <Text style={s.soft}>{distance(c.distanceM)} · {c.powerKw} kW</Text>
          <Text style={{ color: colors.brand, fontWeight: '800', marginTop: 4 }}>{priceLabel(c.pricing)}</Text>
        </View>
      </Pressable>
    );
  }
  const c = i.c;
  return (
    <Pressable onPress={() => open(i)} style={[s.card, wide ? { flexDirection: 'row', gap: 12 } : { width: 230, padding: 12 }]}>
      {wide && (
        <View style={{ width: 48, height: 48, borderRadius: 12, backgroundColor: PUBLIC_SOFT, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ fontSize: 20 }}>⚡</Text>
        </View>
      )}
      <View style={{ flex: wide ? 1 : undefined }}>
        <Text style={{ fontWeight: '700' }} numberOfLines={1}>{c.name}</Text>
        <Text style={s.soft} numberOfLines={1}>{[c.operator, distance(c.distanceM)].filter(Boolean).join(' · ')}</Text>
        <Text style={{ color: PUBLIC_BLUE, fontWeight: '700', marginTop: 4 }}>Public · {speedLabel(c.maxPowerKw)}</Text>
      </View>
    </Pressable>
  );
}

function ShowChips({ show, setShow, instantOnly, setInstantOnly, light }: { show: Show; setShow: (s: Show) => void; instantOnly: boolean; setInstantOnly: (b: boolean) => void; light?: boolean }) {
  const chip = (active: boolean) => [s.chip, { backgroundColor: active ? colors.brand : light ? colors.brandSoft : '#fff', paddingVertical: 6, paddingHorizontal: 12 }];
  const text = (active: boolean) => [s.chipText, { color: active ? '#fff' : colors.brandDark }];
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
      {(['all', 'neighbour', 'public'] as const).map((k) => (
        <Pressable key={k} onPress={() => setShow(k)} style={chip(show === k)}>
          <Text style={text(show === k)}>{k === 'all' ? 'All' : k === 'neighbour' ? 'Neighbours' : 'Public'}</Text>
        </Pressable>
      ))}
      {show !== 'public' && (
        <Pressable onPress={() => setInstantOnly(!instantOnly)} style={chip(instantOnly)}>
          <Text style={text(instantOnly)}>⚡ Instant Book</Text>
        </Pressable>
      )}
    </ScrollView>
  );
}

export default function Find() {
  const map = useRef<MapView>(null);
  const [region, setRegion] = useState<Region>(LONDON);
  const [results, setResults] = useState<ChargerCard[]>([]);
  const [publicResults, setPublicResults] = useState<PublicChargerCard[]>([]);
  const [selected, setSelected] = useState<string>();
  const [q, setQ] = useState('');
  const [show, setShow] = useState<Show>('all');
  const [instantOnly, setInstantOnly] = useState(false);

  const search = useCallback(
    async (r: Region) => {
      const point = { lat: r.latitude, lng: r.longitude };
      const [mine, pub] = await Promise.all([
        show === 'public' ? Promise.resolve([]) : api.chargers.search({ ...point, radiusM: 8000, instantOnly: instantOnly || undefined }).catch(() => null),
        show === 'neighbour' || instantOnly ? Promise.resolve([]) : api.publicChargers.search({ ...point, radiusM: 5000, limit: 100 }).catch(() => null),
      ]);
      if (mine) setResults(mine);
      if (pub) setPublicResults(pub);
    },
    [instantOnly, show],
  );

  useEffect(() => {
    (async () => {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') return search(region);
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const r = { ...LONDON, latitude: pos.coords.latitude, longitude: pos.coords.longitude };
      setRegion(r);
      map.current?.animateToRegion(r, 400);
      search(r);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    search(region);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  async function goTo() {
    try {
      const p = await api.chargers.postcode(q);
      const r = { ...LONDON, latitude: p.lat, longitude: p.lng };
      setRegion(r);
      map.current?.animateToRegion(r, 400);
      search(r);
    } catch {
      /* not a postcode */
    }
  }

  const items: Item[] = useMemo(
    () => [...results.map((c) => ({ kind: 'neighbour' as const, c })), ...publicResults.map((c) => ({ kind: 'public' as const, c }))],
    [results, publicResults],
  );
  const sel = items.find((i) => i.c.id === selected);
  const footer = publicResults.length ? <Text style={[s.faint, { paddingHorizontal: 12, paddingTop: 4 }]}>Public data © Open Charge Map contributors (CC BY 4.0)</Text> : null;

  if (!MAP_AVAILABLE) {
    return (
      <SafeAreaView edges={['top']} style={s.screen}>
        <View style={{ flexDirection: 'row', gap: 8, padding: 12 }}>
          <TextInput style={[s.input, { flex: 1 }]} placeholder="Postcode" autoCapitalize="characters" value={q} onChangeText={setQ} onSubmitEditing={goTo} returnKeyType="search" />
          <Pressable onPress={() => router.push('/scan')} style={{ backgroundColor: colors.brandSoft, borderRadius: 12, paddingHorizontal: 14, justifyContent: 'center' }} accessibilityLabel="Scan QR code">
            <Text style={{ fontSize: 18 }}>▣</Text>
          </Pressable>
        </View>
        <View style={{ paddingHorizontal: 12, marginBottom: 8 }}>
          <ShowChips show={show} setShow={setShow} instantOnly={instantOnly} setInstantOnly={setInstantOnly} light />
        </View>
        <FlatList
          data={items}
          keyExtractor={(i) => i.c.id}
          contentContainerStyle={{ paddingHorizontal: 12, gap: 10, paddingBottom: 24 }}
          ListEmptyComponent={<View style={s.card}><Text style={s.soft}>No chargers near here yet. Try another postcode.</Text></View>}
          ListFooterComponent={footer}
          renderItem={({ item }) => <ItemCard i={item} wide />}
        />
      </SafeAreaView>
    );
  }

  return (
    <View style={s.screen}>
      <MapView
        ref={map}
        style={{ flex: 1 }}
        provider={PROVIDER_GOOGLE}
        initialRegion={region}
        showsUserLocation
        onPress={() => setSelected(undefined)}
        onRegionChangeComplete={(r) => {
          if (Math.abs(r.latitude - region.latitude) > 0.01 || Math.abs(r.longitude - region.longitude) > 0.01) {
            setRegion(r);
            search(r);
          }
        }}
      >
        {publicResults.map((c) => (
          <Marker key={c.id} coordinate={{ latitude: c.lat, longitude: c.lng }} onPress={() => setSelected(c.id)} tracksViewChanges={false}>
            <View style={{ backgroundColor: c.id === selected ? PUBLIC_BLUE : PUBLIC_SOFT, borderRadius: 999, paddingHorizontal: 6, paddingVertical: 3, borderWidth: 1, borderColor: '#bae6fd' }}>
              <Text style={{ color: c.id === selected ? '#fff' : PUBLIC_BLUE, fontWeight: '800', fontSize: 11 }}>⚡{c.maxPowerKw ? Math.round(c.maxPowerKw) : ''}</Text>
            </View>
          </Marker>
        ))}
        {results.map((c) => (
          <Marker key={c.id} coordinate={{ latitude: c.lat, longitude: c.lng }} onPress={() => setSelected(c.id)} zIndex={2}>
            <View style={{ backgroundColor: c.id === selected ? colors.ink : '#fff', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5, borderWidth: 1, borderColor: colors.brandLine }}>
              <Text style={{ color: c.id === selected ? '#fff' : colors.brandDark, fontWeight: '800', fontSize: 12 }}>{c.pricing ? `${c.pricing.pricePence}p` : '⚡'}</Text>
            </View>
          </Marker>
        ))}
      </MapView>

      <SafeAreaView edges={['top']} style={{ position: 'absolute', left: 12, right: 12, top: 0 }}>
        <View style={[s.card, { flexDirection: 'row', gap: 8, padding: 8, marginTop: 8 }]}>
          <TextInput style={[s.input, { flex: 1, paddingVertical: 10 }]} placeholder="Postcode" autoCapitalize="characters" value={q} onChangeText={setQ} onSubmitEditing={goTo} returnKeyType="search" />
          <Pressable onPress={() => router.push('/scan')} style={{ backgroundColor: colors.brandSoft, borderRadius: 12, paddingHorizontal: 14, justifyContent: 'center' }} accessibilityLabel="Scan QR code">
            <Text style={{ fontSize: 18 }}>▣</Text>
          </Pressable>
        </View>
        <View style={{ marginTop: 8 }}>
          <ShowChips show={show} setShow={setShow} instantOnly={instantOnly} setInstantOnly={setInstantOnly} />
        </View>
      </SafeAreaView>

      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 12 }}>
        {sel ? (
          <View style={{ marginHorizontal: 12 }}>
            <ItemCard i={sel} wide />
          </View>
        ) : (
          <FlatList
            horizontal
            data={items}
            keyExtractor={(i) => i.c.id}
            contentContainerStyle={{ paddingHorizontal: 12, gap: 10 }}
            showsHorizontalScrollIndicator={false}
            renderItem={({ item }) => <ItemCard i={item} />}
            ListEmptyComponent={<View style={[s.card, { marginHorizontal: 12 }]}><Text style={s.soft}>No chargers in this area yet.</Text></View>}
          />
        )}
        {footer}
      </View>
    </View>
  );
}
