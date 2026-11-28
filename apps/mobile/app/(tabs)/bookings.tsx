import type { BookingListItem } from '@charger/api-client';
import { formatGBP } from '@charger/core';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { FlatList, Pressable, RefreshControl, Text, View } from 'react-native';
import { Button, StatusBadge } from '@/components/ui';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { fmtSlot } from '@/lib/format';
import { colors, s } from '@/lib/theme';

export default function Bookings() {
  const { user } = useAuth();
  const [scope, setScope] = useState<'upcoming' | 'past'>('upcoming');
  const [items, setItems] = useState<BookingListItem[]>([]);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      setItems(await api.bookings.list(scope));
    } finally {
      setLoading(false);
    }
  }, [user, scope]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  if (!user) {
    return (
      <View style={[s.screen, s.pad, { justifyContent: 'center', gap: 12 }]}>
        <Text style={[s.h2, { textAlign: 'center' }]}>Sign in to see your bookings</Text>
        <Button title="Sign in" onPress={() => router.push('/login')} />
      </View>
    );
  }

  return (
    <View style={s.screen}>
      <View style={{ flexDirection: 'row', margin: 16, backgroundColor: colors.brandSoft, borderRadius: 12, padding: 4 }}>
        {(['upcoming', 'past'] as const).map((sc) => (
          <Pressable key={sc} onPress={() => setScope(sc)} style={{ flex: 1, padding: 10, borderRadius: 10, backgroundColor: scope === sc ? '#fff' : 'transparent', alignItems: 'center' }}>
            <Text style={{ fontWeight: '700', textTransform: 'capitalize', color: scope === sc ? colors.ink : colors.inkSoft }}>{sc}</Text>
          </Pressable>
        ))}
      </View>
      <FlatList
        data={items}
        keyExtractor={(b) => b.id}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}
        contentContainerStyle={{ paddingHorizontal: 16, gap: 10, paddingBottom: 24 }}
        ListEmptyComponent={<Text style={[s.soft, { textAlign: 'center', marginTop: 40 }]}>{scope === 'upcoming' ? 'No upcoming bookings.' : 'No past bookings.'}</Text>}
        renderItem={({ item: b }) => (
          <Pressable onPress={() => router.push(`/booking/${b.id}`)} style={s.card}>
            <View style={s.between}>
              <Text style={[s.body, { fontWeight: '700', flex: 1 }]} numberOfLines={1}>{b.charger.title}</Text>
              <StatusBadge status={b.status} />
            </View>
            <Text style={[s.soft, { marginTop: 4 }]}>{fmtSlot(b.start, b.end)}</Text>
            <Text style={s.faint}>
              {b.ref} · {b.session?.chargePence != null ? `${b.session.kwh} kWh · ${formatGBP(b.session.chargePence)}` : `est. ${formatGBP(b.estimatePence)}`}
            </Text>
          </Pressable>
        )}
      />
    </View>
  );
}
