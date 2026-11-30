import type { BookingDetail } from '@charger/api-client';
import { formatGBP } from '@charger/core';
import * as Location from 'expo-location';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, Image, Linking, Pressable, RefreshControl, ScrollView, Text, TextInput, View } from 'react-native';
import { Button, Card, ErrorText, Row, StatusBadge } from '@/components/ui';
import { api } from '@/lib/api';
import { fmtSlot, fmtTime } from '@/lib/format';
import { enqueue } from '@/lib/offline';
import { takeAndUpload } from '@/lib/photo';
import { colors, s } from '@/lib/theme';

export default function BookingScreen() {
  const { id, qr } = useLocalSearchParams<{ id: string; qr?: string }>();
  const [b, setB] = useState<BookingDetail | null>(null);
  const [error, setError] = useState<unknown>();
  const [busy, setBusy] = useState(false);
  const [percentPrompt, setPercentPrompt] = useState<{ step: 'start' | 'end'; photoUrl: string } | null>(null);
  const [percent, setPercent] = useState('');
  const [stars, setStars] = useState(0);
  const [reviewText, setReviewText] = useState('');
  const [disputeText, setDisputeText] = useState('');

  const load = useCallback(async () => {
    try {
      setB(await api.bookings.get(id));
    } catch (e) {
      setError(e);
    }
  }, [id]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  async function run(fn: () => Promise<unknown>) {
    setBusy(true);
    setError(undefined);
    try {
      await fn();
      await load();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  const checkIn = () =>
    run(async () => {
      if (qr) return api.bookings.checkIn(id, { qrToken: qr });
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') throw new Error('Allow location, or scan the QR code on the charger to check in.');
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      return api.bookings.checkIn(id, { lat: pos.coords.latitude, lng: pos.coords.longitude, accuracyM: pos.coords.accuracy ?? undefined });
    });

  /** Photo first; the API tries to read the battery % from it. If it can't, ask the driver to type it. */
  const photoStep = (step: 'start' | 'end') =>
    run(async () => {
      const photoUrl = await takeAndUpload('dashboard');
      if (!photoUrl) return;
      try {
        if (step === 'start') await api.bookings.start(id, { photoUrl });
        else await api.bookings.end(id, { photoUrl });
      } catch (e) {
        if ((e as { code?: string }).code === 'PERCENT_NEEDED') {
          setPercentPrompt({ step, photoUrl });
          return;
        }
        throw e;
      }
    });

  /** Smart charger: no photos, EVShare starts and stops the charger and reads its meter. */
  const smartStep = (step: 'start' | 'end') =>
    run(async () => {
      if (step === 'start') {
        const r = await api.bookings.start(id, {});
        if (!r.remoteStarted) Alert.alert('Charging started', 'If the charger hasn’t started, check the cable is plugged in firmly.');
      } else {
        const r = await api.bookings.end(id, {});
        Alert.alert('Charging complete', `${r.kwh} kWh measured by the charger · you paid ${formatGBP(r.split.driverTotalPence)}`);
      }
    });

  const submitPercent = () =>
    run(async () => {
      if (!percentPrompt) return;
      const p = Number(percent);
      if (!(p >= 0 && p <= 100)) throw new Error('Enter a percentage between 0 and 100.');
      if (percentPrompt.step === 'start') await api.bookings.start(id, { photoUrl: percentPrompt.photoUrl, percent: p });
      else {
        const r = await api.bookings.end(id, { photoUrl: percentPrompt.photoUrl, percent: p });
        Alert.alert('Charging complete', `${r.kwh} kWh · you paid ${formatGBP(r.split.driverTotalPence)}`);
      }
      setPercentPrompt(null);
      setPercent('');
    });

  if (!b) return <View style={[s.screen, s.pad]}>{error ? <ErrorText error={error} /> : <Text style={s.soft}>Loading…</Text>}</View>;
  const isHost = b.role === 'HOST';
  const split = b.payment?.split;

  return (
    <ScrollView style={s.screen} contentContainerStyle={[s.pad, { gap: 14 }]} refreshControl={<RefreshControl refreshing={false} onRefresh={load} />}>
      <Card style={{ gap: 6 }}>
        <View style={s.between}>
          <Text style={s.faint}>{b.ref}</Text>
          <StatusBadge status={b.status} />
        </View>
        <Text style={s.h2}>{b.charger.title}</Text>
        <Text style={s.soft}>{fmtSlot(b.start, b.end)}</Text>
        <Text style={s.soft}>{isHost ? `Driver: ${b.driver.firstName} · ${b.vehicle.registration}` : `Host: ${b.charger.host.firstName}`}</Text>
        {b.charger.address && <Text style={s.body}>{b.charger.address}</Text>}
        {b.charger.accessNotes && <Text style={[s.body, { backgroundColor: colors.brandSoft, padding: 10, borderRadius: 10 }]}>{b.charger.accessNotes}</Text>}
        {b.charger.address && !isHost && (
          <Button title="Directions" variant="secondary" onPress={() => Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${b.charger.lat},${b.charger.lng}`)} />
        )}
      </Card>

      {isHost && b.status === 'REQUESTED' && (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Button title="Accept" style={{ flex: 1 }} onPress={() => run(() => enqueue({ kind: 'approve', bookingId: b.id }))} />
          <Button title="Decline" variant="secondary" style={{ flex: 1 }} onPress={() => run(() => enqueue({ kind: 'decline', bookingId: b.id }))} />
        </View>
      )}

      {!isHost && b.status === 'CONFIRMED' && (
        <Card style={{ gap: 8 }}>
          <Text style={s.h2}>Arrived?</Text>
          <Text style={s.soft}>Check in when you’re at the charger (from 15 minutes before your start).</Text>
          <Button title={qr ? 'Check in with QR code' : 'Check in'} loading={busy} onPress={checkIn} />
          {!qr && <Button title="Scan the charger’s QR code instead" variant="secondary" onPress={() => router.push('/scan')} />}
        </Card>
      )}

      {!isHost && b.status === 'CHECKED_IN' && !percentPrompt && (
        <Card style={{ gap: 8 }}>
          <Text style={s.h2}>Start charging</Text>
          {b.charger.smart ? (
            <>
              <Text style={s.soft}>This is a smart charger: plug in and tap start. It measures the energy, so no photos are needed.</Text>
              <Button title="Start charging" loading={busy} onPress={() => smartStep('start')} />
            </>
          ) : (
            <>
              <Text style={s.soft}>Plug in, then take a photo of your dashboard showing the battery %.</Text>
              <Button title="Photograph dashboard & start" loading={busy} onPress={() => photoStep('start')} />
            </>
          )}
        </Card>
      )}

      {!isHost && b.status === 'CHARGING' && !percentPrompt && (
        <Card style={{ gap: 8 }}>
          <Text style={s.h2}>Charging since {b.session?.startedAt ? fmtTime(b.session.startedAt) : ''}</Text>
          <Text style={s.soft}>
            {b.session?.startPercent != null ? `Started at ${b.session.startPercent}%. ` : ''}Please finish by {fmtTime(b.end)} to avoid an overstay fee.
          </Text>
          {b.charger.smart ? (
            <Button title="Finish charging" loading={busy} onPress={() => smartStep('end')} />
          ) : (
            <Button title="Unplugged? Photograph dashboard & finish" loading={busy} onPress={() => photoStep('end')} />
          )}
        </Card>
      )}

      {percentPrompt && (
        <Card style={{ gap: 8 }}>
          <Image source={{ uri: percentPrompt.photoUrl }} style={{ height: 160, borderRadius: 12 }} />
          <Text style={s.label}>What battery % does your dashboard show?</Text>
          <TextInput style={s.input} keyboardType="number-pad" maxLength={3} value={percent} onChangeText={setPercent} placeholder="e.g. 47" />
          <Button title="Confirm" loading={busy} onPress={submitPercent} />
        </Card>
      )}

      {split && (
        <Card>
          <Text style={[s.h2, { marginBottom: 6 }]}>{isHost ? 'Your earnings' : 'Receipt'}</Text>
          {b.session?.kwh != null && <Row label="Energy" value={`${b.session.kwh} kWh`} />}
          <Row label="Charging" value={formatGBP(split.chargePence)} />
          {isHost ? (
            <>
              <Row label="EVShare fee (incl. VAT)" value={`−${formatGBP(split.hostCommissionNetPence + split.hostCommissionVatPence)}`} />
              <Row label="You earn" value={formatGBP(split.hostNetPence)} bold />
              {b.status === 'COMPLETED' && <Text style={s.faint}>Available in your wallet 24 hours after the session, unless a query is raised.</Text>}
            </>
          ) : (
            <>
              <Row label="Service fee" value={formatGBP(split.driverFeeNetPence + split.driverFeeVatPence)} />
              <Row label="Total paid" value={formatGBP(split.driverTotalPence)} bold />
            </>
          )}
        </Card>
      )}

      {b.canReview && (
        <Card style={{ gap: 8 }}>
          <Text style={s.h2}>Rate the {isHost ? 'driver' : 'host'}</Text>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {[1, 2, 3, 4, 5].map((n) => (
              <Pressable key={n} onPress={() => setStars(n)} accessibilityLabel={`${n} stars`}>
                <Text style={{ fontSize: 32, color: n <= stars ? colors.spark : '#d9e0dd' }}>★</Text>
              </Pressable>
            ))}
          </View>
          <TextInput style={s.input} placeholder="Anything to add? (optional)" value={reviewText} onChangeText={setReviewText} />
          <Button title="Submit review" disabled={!stars} onPress={() => run(() => api.bookings.review(b.id, { stars, text: reviewText || undefined }))} />
        </Card>
      )}

      {b.status === 'COMPLETED' && !b.dispute && (
        <Card style={{ gap: 8 }}>
          <Text style={s.h2}>Something wrong?</Text>
          <Text style={s.soft}>Raise a query within 24 hours. Payment to the host is paused and we decide within 48 hours. Both dashboard photos are included.</Text>
          <TextInput style={[s.input, { minHeight: 80 }]} multiline placeholder="What happened?" value={disputeText} onChangeText={setDisputeText} />
          <Button title="Raise a query" variant="danger" disabled={disputeText.length < 10} onPress={() => run(() => api.bookings.dispute(b.id, { reason: 'OTHER', description: disputeText }))} />
        </Card>
      )}
      {b.dispute && (
        <Card>
          <Text style={s.h2}>Query {b.dispute.status === 'RESOLVED' ? 'resolved' : 'being reviewed'}</Text>
          {b.dispute.resolution && <Text style={[s.body, { marginTop: 4 }]}>{b.dispute.resolution}</Text>}
        </Card>
      )}

      {['REQUESTED', 'CONFIRMED'].includes(b.status) && (
        <Button
          title="Cancel booking"
          variant="danger"
          onPress={() =>
            Alert.alert('Cancel this booking?', new Date(b.start).getTime() - Date.now() < 2 * 3_600_000 && b.status === 'CONFIRMED' && !isHost ? 'Cancelling now costs 50% of the estimate.' : 'It’s free to cancel now.', [
              { text: 'Keep it', style: 'cancel' },
              { text: 'Cancel booking', style: 'destructive', onPress: () => run(() => api.bookings.cancel(b.id)) },
            ])
          }
        />
      )}

      {!['DECLINED', 'EXPIRED'].includes(b.status) && <Button title={`Message the ${isHost ? 'driver' : 'host'}`} variant="secondary" onPress={() => router.push(`/chat/${b.id}`)} />}
      <ErrorText error={error} />
    </ScrollView>
  );
}
