import type { ChargingRequest } from '@charger/api-client';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';
import { ScrollView, Text, TextInput } from 'react-native';
import { Button, Card, ErrorText } from '@/components/ui';
import { api } from '@/lib/api';
import { colors, s } from '@/lib/theme';

const WEB = 'https://charger.dbsgroup.io';

export default function ChargingRequestScreen() {
  const [mine, setMine] = useState<ChargingRequest | null>();
  const [postcode, setPostcode] = useState('');
  const [note, setNote] = useState('');
  const [msg, setMsg] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>();

  useEffect(() => {
    api.community.myRequest().then((r) => setMine(r.request)).catch(() => setMine(null));
  }, []);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(undefined);
    try {
      await fn();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScrollView style={s.screen} contentContainerStyle={[s.pad, { gap: 14 }]} keyboardShouldPersistTaps="handled">
      <Text style={s.soft}>Add yourself to the community map so hosts near you can see there’s demand for charging. Only an approximate area (about 1 km) is shown, never your name or postcode.</Text>
      {mine ? (
        <Card style={{ gap: 10 }}>
          <Text style={s.body}>You’re on the map near <Text style={{ fontWeight: '700' }}>{mine.area ?? mine.postcode}</Text>{mine.note ? ` — “${mine.note}”` : ''}.</Text>
          {msg && <Text style={{ color: colors.brand }}>{msg}</Text>}
          <ErrorText error={error} />
          <Button title="Remove me from the map" variant="secondary" loading={busy} onPress={() => run(async () => { await api.community.removeRequest(); setMine(null); setMsg(undefined); })} />
        </Card>
      ) : (
        <Card style={{ gap: 10 }}>
          <Text style={s.label}>Your postcode</Text>
          <TextInput style={s.input} autoCapitalize="characters" placeholder="e.g. SW1A 1AA" value={postcode} onChangeText={setPostcode} />
          <Text style={s.label}>Note (optional)</Text>
          <TextInput style={s.input} placeholder="e.g. Overnight, weekdays" maxLength={140} value={note} onChangeText={setNote} />
          <ErrorText error={error} />
          <Button
            title="Add me to the map"
            loading={busy}
            onPress={() =>
              run(async () => {
                const r = await api.community.setRequest({ postcode, note: note || undefined });
                setMine(r);
                setMsg(r.nearbyHosts ? `${r.nearbyHosts} host${r.nearbyHosts === 1 ? '' : 's'} within 2 miles. Check the Find tab to book.` : 'Added. Hosts near you will see there’s demand.');
              })
            }
          />
        </Card>
      )}
      <Button title="Open the community map" variant="secondary" onPress={() => WebBrowser.openBrowserAsync(`${WEB}/community-map`)} />
    </ScrollView>
  );
}
