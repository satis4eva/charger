import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { ErrorText } from '@/components/ui';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { s } from '@/lib/theme';

/**
 * Opened by scanning the sticker (or the charger://qr/<token> link).
 * If the driver has a booking at this charger now, go straight to it with QR check-in;
 * otherwise show the charger so they can book it.
 */
export default function QrLanding() {
  const { token } = useLocalSearchParams<{ token: string }>();
  const { user } = useAuth();
  const [error, setError] = useState<unknown>();

  useEffect(() => {
    (async () => {
      try {
        if (!user) {
          router.replace('/login');
          return;
        }
        const charger = await api.chargers.byQr(token);
        const upcoming = await api.bookings.list('upcoming');
        const now = Date.now();
        const match = upcoming.find(
          (b) => b.charger.id === charger.id && new Date(b.start).getTime() - 15 * 60_000 <= now && new Date(b.end).getTime() >= now,
        );
        if (match) router.replace({ pathname: '/booking/[id]', params: { id: match.id, qr: token } });
        else router.replace(`/charger/${charger.id}`);
      } catch (e) {
        setError(e);
      }
    })();
  }, [token, user]);

  return <View style={[s.screen, s.pad]}>{error ? <ErrorText error={error} /> : <Text style={s.soft}>Finding the charger…</Text>}</View>;
}
