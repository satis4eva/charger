import { CONNECTOR_LABEL, type Vehicle } from '@charger/api-client';
import * as WebBrowser from 'expo-web-browser';
import { useCallback, useEffect, useState } from 'react';
import { ScrollView, Text, TextInput, View } from 'react-native';
import { Button, Card, ErrorText } from '@/components/ui';
import { api } from '@/lib/api';
import { s } from '@/lib/theme';

export default function Vehicles() {
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [cards, setCards] = useState<Array<{ id: string; brand: string; last4: string }>>([]);
  const [reg, setReg] = useState('');
  const [found, setFound] = useState<{ make: string; model: string; batteryKwh: string } | null>(null);
  const [error, setError] = useState<unknown>();

  const load = useCallback(() => {
    api.me.vehicles().then(setVehicles);
    api.me.cards().then(setCards).catch(() => setCards([]));
  }, []);
  useEffect(load, [load]);

  return (
    <ScrollView style={s.screen} contentContainerStyle={[s.pad, { gap: 14 }]} keyboardShouldPersistTaps="handled">
      <Card style={{ gap: 10 }}>
        <Text style={s.h2}>Your cars</Text>
        {vehicles.map((v) => (
          <View key={v.id} style={s.between}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontWeight: '700' }}>{v.registration}{v.isDefault ? ' · default' : ''}</Text>
              <Text style={s.soft}>{[v.make, v.model].filter(Boolean).join(' ') || 'Unknown model'} · {CONNECTOR_LABEL[v.connector]}{v.batteryKwh ? ` · ${v.batteryKwh} kWh` : ''}</Text>
            </View>
            <Text style={{ color: '#b42318' }} onPress={async () => { await api.me.removeVehicle(v.id); load(); }}>Remove</Text>
          </View>
        ))}
        <TextInput style={s.input} placeholder="Number plate" autoCapitalize="characters" value={reg} onChangeText={(t) => setReg(t.toUpperCase())} />
        {!found ? (
          <Button
            title="Look up"
            variant="secondary"
            disabled={reg.length < 2}
            onPress={async () => {
              setError(undefined);
              try {
                const v = await api.me.lookupVehicle(reg);
                setFound({ make: v.make ?? '', model: v.model ?? '', batteryKwh: v.batteryKwh ? String(v.batteryKwh) : '' });
              } catch (e) {
                setError(e);
                setFound({ make: '', model: '', batteryKwh: '' });
              }
            }}
          />
        ) : (
          <>
            <TextInput style={s.input} placeholder="Make" value={found.make} onChangeText={(t) => setFound({ ...found, make: t })} />
            <TextInput style={s.input} placeholder="Model" value={found.model} onChangeText={(t) => setFound({ ...found, model: t })} />
            <TextInput style={s.input} placeholder="Battery size (kWh)" keyboardType="decimal-pad" value={found.batteryKwh} onChangeText={(t) => setFound({ ...found, batteryKwh: t })} />
            <Text style={s.faint}>The battery size makes estimates and photo-based billing accurate.</Text>
            <Button
              title="Save car"
              onPress={async () => {
                setError(undefined);
                try {
                  await api.me.addVehicle({ registration: reg, make: found.make || undefined, model: found.model || undefined, batteryKwh: found.batteryKwh ? Number(found.batteryKwh) : undefined, connector: 'TYPE2_SOCKET' });
                  setReg('');
                  setFound(null);
                  load();
                } catch (e) {
                  setError(e);
                }
              }}
            />
          </>
        )}
        <ErrorText error={error} />
      </Card>

      <Card style={{ gap: 10 }}>
        <Text style={s.h2}>Payment card</Text>
        {cards.length ? cards.map((c) => <Text key={c.id} style={s.body}>{c.brand.toUpperCase()} ending {c.last4}</Text>) : <Text style={s.soft}>Add a card before your first booking.</Text>}
        <Button
          title={cards.length ? 'Add another card' : 'Add a card'}
          variant="secondary"
          onPress={async () => {
            const r = await api.me.startCardSetup();
            if (r.hostedUrl && !r.hostedUrl.startsWith('about:')) await WebBrowser.openBrowserAsync(r.hostedUrl);
            load();
          }}
        />
      </Card>
    </ScrollView>
  );
}
