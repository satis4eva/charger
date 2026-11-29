import { priceLabel, type ChargerCard } from '@charger/api-client';
import Constants from 'expo-constants';
import * as Location from 'expo-location';
import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { FlatList, Image, Platform, Pressable, Text, TextInput, View } from 'react-native';
import MapView, { Marker, PROVIDER_GOOGLE, type Region } from 'react-native-maps';
import { SafeAreaView } from 'react-native-safe-area-context';
import { api } from '@/lib/api';
import { colors, s } from '@/lib/theme';

/** The Android Google map needs an API key in the build; without one it crashes, so show a list. */
const MAP_AVAILABLE = Platform.OS !== 'android' || Boolean(Constants.expoConfig?.extra?.hasAndroidMapsKey);

const LONDON: Region = { latitude: 51.5072, longitude: -0.1276, latitudeDelta: 0.08, longitudeDelta: 0.08 };

function distance(m?: number) {
  if (m === undefined) return '';
  return m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1609.34).toFixed(1)} mi`;
}

export default function Find() {
  const map = useRef<MapView>(null);
  const [region, setRegion] = useState<Region>(LONDON);
  const [results, setResults] = useState<ChargerCard[]>([]);
  const [selected, setSelected] = useState<string>();
  const [q, setQ] = useState('');
  const [instantOnly, setInstantOnly] = useState(false);

  const search = useCallback(
    async (r: Region) => {
      try {
        setResults(await api.chargers.search({ lat: r.latitude, lng: r.longitude, radiusM: 8000, instantOnly: instantOnly || undefined }));
      } catch {
        /* keep previous results */
      }
    },
    [instantOnly],
  );

  useEffect(() => {
    (async () => {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') return search(LONDON);
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const r = { ...LONDON, latitude: pos.coords.latitude, longitude: pos.coords.longitude };
      setRegion(r);
      map.current?.animateToRegion(r, 400);
      search(r);
    })();
  }, [search]);

  async function goTo() {
    try {
      const p = await api.chargers.postcode(q);
      const r = { ...LONDON, latitude: p.lat, longitude: p.lng };
      map.current?.animateToRegion(r, 400);
      search(r);
    } catch {
      /* not a postcode */
    }
  }

  const sel = results.find((r) => r.id === selected);

  if (!MAP_AVAILABLE) {
    return (
      <SafeAreaView edges={['top']} style={s.screen}>
        <View style={{ flexDirection: 'row', gap: 8, padding: 12 }}>
          <TextInput style={[s.input, { flex: 1 }]} placeholder="Postcode" autoCapitalize="characters" value={q} onChangeText={setQ} onSubmitEditing={goTo} returnKeyType="search" />
          <Pressable onPress={() => router.push('/scan')} style={{ backgroundColor: colors.brandSoft, borderRadius: 12, paddingHorizontal: 14, justifyContent: 'center' }} accessibilityLabel="Scan QR code">
            <Text style={{ fontSize: 18 }}>▣</Text>
          </Pressable>
        </View>
        <Pressable onPress={() => setInstantOnly(!instantOnly)} style={[s.chip, { marginLeft: 12, marginBottom: 8, backgroundColor: instantOnly ? colors.brand : colors.brandSoft }]}>
          <Text style={[s.chipText, { color: instantOnly ? '#fff' : colors.brandDark }]}>⚡ Instant Book only</Text>
        </Pressable>
        <FlatList
          data={results}
          keyExtractor={(c) => c.id}
          contentContainerStyle={{ paddingHorizontal: 12, gap: 10, paddingBottom: 24 }}
          ListEmptyComponent={<View style={s.card}><Text style={s.soft}>No chargers near here yet. Try another postcode.</Text></View>}
          renderItem={({ item }) => (
            <Pressable onPress={() => router.push(`/charger/${item.id}`)} style={[s.card, { flexDirection: 'row', gap: 12 }]}>
              {item.photos[0] ? <Image source={{ uri: item.photos[0] }} style={{ width: 72, height: 72, borderRadius: 12 }} /> : null}
              <View style={{ flex: 1 }}>
                <Text style={{ fontWeight: '700' }} numberOfLines={1}>{item.title}</Text>
                <Text style={s.soft}>{distance(item.distanceM)} · {item.powerKw} kW</Text>
                <Text style={{ color: colors.brand, fontWeight: '800', marginTop: 4 }}>{priceLabel(item.pricing)}</Text>
              </View>
            </Pressable>
          )}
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
        onRegionChangeComplete={(r) => {
          if (Math.abs(r.latitude - region.latitude) > 0.01 || Math.abs(r.longitude - region.longitude) > 0.01) {
            setRegion(r);
            search(r);
          }
        }}
      >
        {results.map((c) => (
          <Marker key={c.id} coordinate={{ latitude: c.lat, longitude: c.lng }} onPress={() => setSelected(c.id)}>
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
        <Pressable onPress={() => setInstantOnly(!instantOnly)} style={[s.chip, { marginTop: 8, backgroundColor: instantOnly ? colors.brand : '#fff' }]}>
          <Text style={[s.chipText, { color: instantOnly ? '#fff' : colors.brandDark }]}>⚡ Instant Book only</Text>
        </Pressable>
      </SafeAreaView>

      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 12 }}>
        {sel ? (
          <Pressable onPress={() => router.push(`/charger/${sel.id}`)} style={[s.card, { marginHorizontal: 12, flexDirection: 'row', gap: 12 }]}>
            {sel.photos[0] ? <Image source={{ uri: sel.photos[0] }} style={{ width: 84, height: 84, borderRadius: 12 }} /> : null}
            <View style={{ flex: 1 }}>
              <Text style={[s.body, { fontWeight: '700' }]} numberOfLines={1}>{sel.title}</Text>
              <Text style={s.soft}>{distance(sel.distanceM)} · {sel.powerKw} kW</Text>
              <Text style={{ color: colors.brand, fontWeight: '800', marginTop: 4 }}>{priceLabel(sel.pricing)}</Text>
              {sel.instantBook && <Text style={s.faint}>⚡ Instant Book</Text>}
            </View>
          </Pressable>
        ) : (
          <FlatList
            horizontal
            data={results}
            keyExtractor={(c) => c.id}
            contentContainerStyle={{ paddingHorizontal: 12, gap: 10 }}
            showsHorizontalScrollIndicator={false}
            renderItem={({ item }) => (
              <Pressable onPress={() => router.push(`/charger/${item.id}`)} style={[s.card, { width: 220, padding: 12 }]}>
                <Text style={{ fontWeight: '700' }} numberOfLines={1}>{item.title}</Text>
                <Text style={s.soft}>{distance(item.distanceM)} · {item.powerKw} kW</Text>
                <Text style={{ color: colors.brand, fontWeight: '800', marginTop: 4 }}>{priceLabel(item.pricing)}</Text>
              </Pressable>
            )}
            ListEmptyComponent={<View style={[s.card, { marginHorizontal: 12 }]}><Text style={s.soft}>No chargers in this area yet.</Text></View>}
          />
        )}
      </View>
    </View>
  );
}
