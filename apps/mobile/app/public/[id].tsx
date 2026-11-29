import { CONNECTOR_LABEL, speedLabel, type PublicChargerDetail } from '@charger/api-client';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { api } from '@/lib/api';
import { colors, s } from '@/lib/theme';

const BLUE = '#075985';

function directions(c: { lat: number; lng: number; name: string }) {
  const label = encodeURIComponent(c.name);
  const url = Platform.OS === 'ios' ? `http://maps.apple.com/?daddr=${c.lat},${c.lng}&q=${label}` : `google.navigation:q=${c.lat},${c.lng}`;
  Linking.openURL(url).catch(() => Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${c.lat},${c.lng}`));
}

export default function PublicChargePoint() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [c, setC] = useState<PublicChargerDetail>();
  const [error, setError] = useState<string>();

  useEffect(() => {
    api.publicChargers.get(id).then(setC).catch((e) => setError(e?.message ?? 'Couldn’t load this charge point.'));
  }, [id]);

  if (error) return <View style={[s.screen, s.pad]}><Text style={s.soft}>{error}</Text></View>;
  if (!c) return <View style={[s.screen, { justifyContent: 'center' }]}><ActivityIndicator color={colors.brand} /></View>;

  const Row = ({ label, value }: { label: string; value: string }) => (
    <View style={[s.between, { paddingVertical: 8, borderTopWidth: 1, borderTopColor: '#eef2f0' }]}>
      <Text style={s.soft}>{label}</Text>
      <Text style={[s.body, { fontWeight: '600', flexShrink: 1, textAlign: 'right', marginLeft: 12 }]}>{value}</Text>
    </View>
  );

  return (
    <ScrollView style={s.screen} contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 40 }}>
      <Stack.Screen options={{ title: 'Charge point' }} />
      <View>
        <Text style={{ color: BLUE, fontWeight: '700', fontSize: 12 }}>PUBLIC CHARGE POINT</Text>
        <Text style={[s.h1, { marginTop: 4 }]}>{c.name}</Text>
        <Text style={s.soft}>{[c.address, c.town, c.postcode].filter(Boolean).join(', ')}</Text>
      </View>
      {!c.operational && (
        <View style={{ backgroundColor: colors.warnSoft, borderRadius: 12, padding: 12 }}>
          <Text style={{ color: colors.warn }}>Reported as not working{c.status ? ` (${c.status})` : ''}.</Text>
        </View>
      )}
      <Pressable onPress={() => directions(c)} style={{ backgroundColor: colors.brand, borderRadius: 14, padding: 14, alignItems: 'center' }}>
        <Text style={{ color: '#fff', fontWeight: '700', fontSize: 16 }}>Directions</Text>
      </Pressable>
      <View style={s.card}>
        <Text style={s.h2}>Details</Text>
        <View style={{ marginTop: 8 }}>
          <Row label="Top speed" value={speedLabel(c.maxPowerKw)} />
          <Row label="Operator" value={c.operator ?? 'Not reported'} />
          <Row label="Cost" value={c.usageCost ?? 'Check charger or app'} />
          <Row label="Access" value={c.usageType ?? 'Not reported'} />
          <Row label="Bays" value={String(c.points)} />
        </View>
      </View>
      <View style={s.card}>
        <Text style={s.h2}>Connectors</Text>
        <View style={{ marginTop: 8 }}>
          {c.connections.length ? (
            c.connections.map((k, i) => <Row key={i} label={k.connector ? CONNECTOR_LABEL[k.connector] : k.type} value={`${k.powerKw ? `${k.powerKw} kW` : '—'} × ${k.quantity}`} />)
          ) : (
            <Text style={s.soft}>Not reported.</Text>
          )}
        </View>
      </View>
      <Pressable onPress={() => router.push('/')} style={[s.card, { backgroundColor: colors.brandSoft }]}>
        <Text style={{ fontWeight: '700', color: colors.brandDark }}>Prefer a neighbour’s charger?</Text>
        <Text style={[s.soft, { marginTop: 2 }]}>Home chargers nearby are often cheaper. Switch the map to “Neighbours”.</Text>
      </Pressable>
      <Text style={s.faint}>
        Source: {c.dataProvider ?? 'Open Charge Map contributors'}{c.dataLicence ? ` — ${c.dataLicence}` : ''}. Via Open Charge Map. Details can change; check before you travel.
      </Text>
      <Pressable onPress={() => Linking.openURL(c.sourceUrl)}>
        <Text style={[s.faint, { textDecorationLine: 'underline' }]}>Report a change</Text>
      </Pressable>
    </ScrollView>
  );
}
