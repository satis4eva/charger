import { CONNECTOR_LABEL, priceLabel, type ChargerDetail, type Quote, type Vehicle } from '@charger/api-client';
import { formatGBP } from '@charger/core';
import DateTimePicker from '@react-native-community/datetimepicker';
import * as LocalAuthentication from 'expo-local-authentication';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Image, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { Button, Card, Chip, ErrorText, Row } from '@/components/ui';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { fmtSlot } from '@/lib/format';
import { colors, s } from '@/lib/theme';

function defaultSlot() {
  const start = new Date();
  start.setMinutes(Math.ceil(start.getMinutes() / 15) * 15 + 15, 0, 0);
  return { start, end: new Date(start.getTime() + 3 * 3_600_000) };
}

/** Ask for Face ID / fingerprint before committing money, when the phone supports it. */
async function confirmWithBiometrics(): Promise<boolean> {
  const has = (await LocalAuthentication.hasHardwareAsync()) && (await LocalAuthentication.isEnrolledAsync());
  if (!has) return true;
  const r = await LocalAuthentication.authenticateAsync({ promptMessage: 'Confirm your booking', fallbackLabel: 'Use passcode' });
  return r.success;
}

export default function ChargerScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();
  const [c, setC] = useState<ChargerDetail | null>(null);
  const [{ start, end }, setSlot] = useState(defaultSlot);
  const [picking, setPicking] = useState<'start' | 'end' | null>(null);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [vehicleId, setVehicleId] = useState<string>();
  const [quote, setQuote] = useState<Quote | null>(null);
  const [note, setNote] = useState('');
  const [error, setError] = useState<unknown>();
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.chargers.get(id).then(setC).catch(setError);
  }, [id]);

  useEffect(() => {
    if (!user) return;
    api.me.vehicles().then((v) => {
      setVehicles(v);
      setVehicleId(v.find((x) => x.isDefault)?.id ?? v[0]?.id);
    });
  }, [user]);

  useEffect(() => {
    if (!vehicleId || end <= start) return;
    setError(undefined);
    api.bookings.quote({ chargerId: id, vehicleId, start: start.toISOString(), end: end.toISOString() }).then(setQuote).catch((e) => { setQuote(null); setError(e); });
  }, [id, vehicleId, start, end]);

  async function book() {
    if (!c || !vehicleId) return;
    if (!(await confirmWithBiometrics())) return;
    setBusy(true);
    setError(undefined);
    try {
      const b = await api.bookings.create({ chargerId: c.id, vehicleId, start: start.toISOString(), end: end.toISOString(), mode: c.instantBook ? 'INSTANT' : 'DESTINATION', note: note || undefined });
      router.replace(`/booking/${b.id}`);
    } catch (e) {
      setError(e);
      if ((e as { code?: string }).code === 'NO_CARD') router.push('/vehicles');
    } finally {
      setBusy(false);
    }
  }

  if (!c) return <View style={[s.screen, s.pad]}>{error ? <ErrorText error={error} /> : <Text style={s.soft}>Loading…</Text>}</View>;

  return (
    <ScrollView style={s.screen} contentContainerStyle={{ paddingBottom: 40 }}>
      {c.photos[0] ? <Image source={{ uri: c.photos[0] }} style={{ width: '100%', height: 220 }} /> : <View style={{ height: 140, backgroundColor: colors.brandSoft }} />}
      <View style={[s.pad, { gap: 12 }]}>
        <Text style={s.h1}>{c.title}</Text>
        <Text style={s.soft}>{c.town} {c.postcodeArea} · {c.ratingAvg ? `★ ${c.ratingAvg.toFixed(1)} (${c.ratingCount})` : 'New'}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          <Chip label={`${c.powerKw} kW`} />
          <Chip label={CONNECTOR_LABEL[c.connector]} />
          {c.instantBook && <Chip label="⚡ Instant Book" />}
          {c.allowUnattended && <Chip label="Host needn’t be home" />}
        </View>
        <Text style={[s.h2, { color: colors.brand }]}>{priceLabel(c.pricing)}</Text>
        {c.description ? <Text style={s.body}>{c.description}</Text> : null}
        {c.parkingNotes ? <Text style={s.soft}>Parking: {c.parkingNotes}</Text> : null}
        {c.houseRules ? <Text style={s.soft}>House rules: {c.houseRules}</Text> : null}

        <Card style={{ gap: 10 }}>
          <Text style={s.h2}>Book</Text>
          {!user ? (
            <Button title="Sign in to book" onPress={() => router.push('/login')} />
          ) : !vehicles.length ? (
            <Button title="Add your car to book" onPress={() => router.push('/vehicles')} />
          ) : (
            <>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Pressable onPress={() => setPicking('start')} style={[s.input, { flex: 1 }]}>
                  <Text style={s.faint}>From</Text>
                  <Text style={s.body}>{start.toLocaleString('en-GB', { weekday: 'short', hour: '2-digit', minute: '2-digit' })}</Text>
                </Pressable>
                <Pressable onPress={() => setPicking('end')} style={[s.input, { flex: 1 }]}>
                  <Text style={s.faint}>Until</Text>
                  <Text style={s.body}>{end.toLocaleString('en-GB', { weekday: 'short', hour: '2-digit', minute: '2-digit' })}</Text>
                </Pressable>
              </View>
              {picking && (
                <DateTimePicker
                  value={picking === 'start' ? start : end}
                  mode="datetime"
                  minuteInterval={15}
                  minimumDate={new Date()}
                  display={Platform.OS === 'ios' ? 'inline' : 'default'}
                  onChange={(_, d) => {
                    if (Platform.OS !== 'ios') setPicking(null);
                    if (!d) return;
                    if (picking === 'start') setSlot({ start: d, end: new Date(d.getTime() + (end.getTime() - start.getTime())) });
                    else setSlot({ start, end: d });
                  }}
                />
              )}
              {picking && Platform.OS === 'ios' && <Button title="Done" variant="secondary" onPress={() => setPicking(null)} />}
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                {vehicles.map((v) => (
                  <Pressable key={v.id} onPress={() => setVehicleId(v.id)} style={[s.chip, { backgroundColor: v.id === vehicleId ? colors.brand : colors.brandSoft }]}>
                    <Text style={[s.chipText, { color: v.id === vehicleId ? '#fff' : colors.brandDark }]}>{v.registration}</Text>
                  </Pressable>
                ))}
              </View>
              <TextInput style={s.input} placeholder="Message for the host (optional)" value={note} onChangeText={setNote} />
              {quote && (
                <View style={{ backgroundColor: colors.brandSoft, borderRadius: 12, padding: 12 }}>
                  <Text style={[s.faint, { marginBottom: 4 }]}>{fmtSlot(start, end)}</Text>
                  <Row label={`Charging (~${quote.estimateKwh} kWh)`} value={formatGBP(quote.estimatePence)} />
                  <Row label="Service fee" value={formatGBP(quote.driverFeePence)} />
                  <Row label="Estimated total" value={formatGBP(quote.totalPence)} bold />
                  <Text style={[s.faint, { marginTop: 4 }]}>We hold {formatGBP(quote.holdPence)} and only charge for what you use.</Text>
                </View>
              )}
              <ErrorText error={error} />
              <Button title={c.instantBook ? 'Book now' : 'Request to book'} loading={busy} disabled={!quote} onPress={book} />
              <Text style={[s.faint, { textAlign: 'center' }]}>Free cancellation until 2 hours before the start.</Text>
            </>
          )}
        </Card>

        {c.reviews.length > 0 && <Text style={s.h2}>Reviews</Text>}
        {c.reviews.map((r) => (
          <Card key={r.id}>
            <View style={s.between}>
              <Text style={{ fontWeight: '700' }}>{r.author.firstName}</Text>
              <Text style={{ color: colors.spark }}>{'★'.repeat(r.stars)}</Text>
            </View>
            {r.text ? <Text style={[s.body, { marginTop: 4 }]}>{r.text}</Text> : null}
          </Card>
        ))}
      </View>
    </ScrollView>
  );
}
