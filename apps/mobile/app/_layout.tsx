import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider } from '@/lib/auth';
import { startOutbox } from '@/lib/offline';
import { listenForNotificationResponses, setupNotificationCategories } from '@/lib/push';
import { colors } from '@/lib/theme';

export default function RootLayout() {
  useEffect(() => {
    setupNotificationCategories().catch(() => undefined);
    const offPush = listenForNotificationResponses();
    const offOutbox = startOutbox();
    return () => {
      offPush();
      offOutbox();
    };
  }, []);

  return (
    <SafeAreaProvider>
      <AuthProvider>
        <StatusBar style="dark" />
        <Stack screenOptions={{ headerTintColor: colors.brand, headerTitleStyle: { color: colors.ink, fontWeight: '700' }, contentStyle: { backgroundColor: colors.bg } }}>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="login" options={{ title: 'Sign in', presentation: 'modal' }} />
          <Stack.Screen name="signup" options={{ title: 'Create account', presentation: 'modal' }} />
          <Stack.Screen name="charger/[id]" options={{ title: 'Charger' }} />
          <Stack.Screen name="booking/[id]" options={{ title: 'Booking' }} />
          <Stack.Screen name="chat/[id]" options={{ title: 'Messages' }} />
          <Stack.Screen name="scan" options={{ title: 'Scan charger QR', presentation: 'modal' }} />
          <Stack.Screen name="qr/[token]" options={{ title: 'Charger' }} />
          <Stack.Screen name="public/[id]" options={{ title: 'Charge point' }} />
          <Stack.Screen name="vehicles" options={{ title: 'Your cars' }} />
          <Stack.Screen name="verify-phone" options={{ title: 'Verify your phone' }} />
          <Stack.Screen name="charging-request" options={{ title: 'Community map' }} />
        </Stack>
      </AuthProvider>
    </SafeAreaProvider>
  );
}
