import { priceLabel, type BookingListItem, type HostCharger, type Wallet } from '@charger/api-client';
import { formatGBP, MIN_WITHDRAWAL_PENCE } from '@charger/core';
import { router, useFocusEffect } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useCallback, useState } from 'react';
import { Alert, Pressable, RefreshControl, ScrollView, Switch, Text, View } from 'react-native';
import { Button, Card, ErrorText, StatusBadge } from '@/components/ui';
import { api, WEB_URL } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { fmtSlot } from '@/lib/format';
import { enqueue, pendingCount } from '@/lib/offline';
import { colors, s } from '@/lib/theme';

export default function Host() {
  const { user, reload } = useAuth();
  const [requests, setRequests] = useState<BookingListItem[]>([]);
  const [upcoming, setUpcoming] = useState<BookingListItem[]>([]);
  const [chargers, setChargers] = useState<HostCharger[]>([]);
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [queued, setQueued] = useState(0);
  const [error, setError] = useState<unknown>();
  const [loading, setLoading] = useState(false);
  const isHost = user?.roles.includes('HOST');

  const load = useCallback(async () => {
    if (!isHost) return;
    setLoading(true);
    try {
      const [r, u, c, w] = await Promise.all([api.host.bookings('requests'), api.host.bookings('upcoming'), api.host.chargers(), api.host.wallet()]);
      setRequests(r);
      setUpcoming(u);
      setChargers(c);
      setWallet(w);
      setQueued(await pendingCount());
    } catch (e) {
      setError(e);
    } finally {
      setLoading(false);
    }
  }, [isHost]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  async function answer(b: BookingListItem, kind: 'approve' | 'decline') {
    setError(undefined);
    try {
      const r = await enqueue({ kind, bookingId: b.id });
      if (r === 'queued') Alert.alert('No signal', 'Saved — we’ll send it as soon as you’re back online.');
      load();
    } catch (e) {
      setError(e);
    }
  }

  if (!user) {
    return (
      <View style={[s.screen, s.pad, { justifyContent: 'center', gap: 12 }]}>
        <Text style={[s.h2, { textAlign: 'center' }]}>Earn from your home charger</Text>
        <Text style={[s.soft, { textAlign: 'center' }]}>Share it with drivers nearby when you’re not using it.</Text>
        <Button title="Create an account" onPress={() => router.push('/signup')} />
      </View>
    );
  }

  if (!isHost) {
    return (
      <View style={[s.screen, s.pad, { justifyContent: 'center', gap: 12 }]}>
        <Text style={[s.h2, { textAlign: 'center' }]}>Got a charger at home?</Text>
        <Text style={[s.soft, { textAlign: 'center' }]}>Turn on hosting for this account — same login, both roles.</Text>
        <Button title="Start hosting" onPress={async () => { await api.me.becomeHost(); await reload(); }} />
      </View>
    );
  }

  return (
    <ScrollView style={s.screen} contentContainerStyle={[s.pad, { gap: 14 }]} refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}>
      {!user.payoutsEnabled && (
        <Card style={{ backgroundColor: colors.warnSoft }}>
          <Text style={{ color: colors.warn, fontWeight: '700' }}>Set up payouts</Text>
          <Text style={{ color: colors.warn, marginTop: 2 }}>A quick ID check and bank details — needed before your charger goes live.</Text>
          <Button
            title="Set up payouts"
            variant="secondary"
            style={{ marginTop: 10 }}
            onPress={async () => {
              const r = await api.host.startPayouts();
              if (r.onboardingUrl) await WebBrowser.openBrowserAsync(r.onboardingUrl);
              reload();
            }}
          />
        </Card>
      )}

      <Card>
        <Text style={s.soft}>Available to withdraw</Text>
        <Text style={[s.h1, { color: colors.brand }]}>{formatGBP(wallet?.availablePence ?? 0)}</Text>
        <Text style={s.faint}>{formatGBP(wallet?.pendingPence ?? 0)} pending (released 24h after each session)</Text>
        <Button
          title="Withdraw"
          style={{ marginTop: 12 }}
          disabled={!wallet || wallet.availablePence < MIN_WITHDRAWAL_PENCE || !user.payoutsEnabled}
          onPress={async () => {
            try {
              await api.host.withdraw();
              Alert.alert('Payout on its way');
              load();
            } catch (e) {
              setError(e);
            }
          }}
        />
        <View style={[s.between, { marginTop: 12 }]}>
          <Text style={s.soft}>Pay me every Monday</Text>
          <Switch value={!!user.autoPayout} trackColor={{ true: colors.brand }} onValueChange={async (v) => { await api.me.update({ autoPayout: v }); reload(); }} />
        </View>
      </Card>

      <ErrorText error={error} />
      {queued > 0 && <Text style={s.faint}>{queued} answer{queued > 1 ? 's' : ''} waiting to send when you’re back online.</Text>}

      <Text style={s.h2}>Requests</Text>
      {!requests.length && <Text style={s.soft}>No requests waiting.</Text>}
      {requests.map((b) => (
        <Card key={b.id}>
          <Text style={{ fontWeight: '700' }}>{b.driver?.firstName} · {b.vehicle?.registration} {b.vehicle?.make ?? ''}</Text>
          <Text style={s.soft}>{b.charger.title}</Text>
          <Text style={s.soft}>{fmtSlot(b.start, b.end)} · est. {formatGBP(b.estimatePence)}</Text>
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
            <Button title="Accept" style={{ flex: 1 }} onPress={() => answer(b, 'approve')} />
            <Button title="Decline" variant="secondary" style={{ flex: 1 }} onPress={() => answer(b, 'decline')} />
          </View>
        </Card>
      ))}

      <Text style={s.h2}>Coming up</Text>
      {!upcoming.length && <Text style={s.soft}>Nothing booked yet.</Text>}
      {upcoming.map((b) => (
        <Pressable key={b.id} onPress={() => router.push(`/booking/${b.id}`)}>
          <Card>
            <View style={s.between}>
              <Text style={{ fontWeight: '700' }}>{b.driver?.firstName} · {b.vehicle?.registration}</Text>
              <StatusBadge status={b.status} />
            </View>
            <Text style={s.soft}>{fmtSlot(b.start, b.end)}</Text>
          </Card>
        </Pressable>
      ))}

      <Text style={s.h2}>Your chargers</Text>
      {chargers.map((c) => (
        <Card key={c.id}>
          <View style={s.between}>
            <Text style={{ fontWeight: '700', flex: 1 }}>{c.title}</Text>
            <Text style={[s.faint, { fontWeight: '700' }]}>{c.status}</Text>
          </View>
          <Text style={s.soft}>{priceLabel(c.pricing)}</Text>
        </Card>
      ))}
      <Button title={chargers.length ? 'Manage listings on the web' : 'List your charger'} variant="secondary" onPress={() => WebBrowser.openBrowserAsync(`${WEB_URL}/host${chargers.length ? '' : '/chargers/new'}`)} />
    </ScrollView>
  );
}
