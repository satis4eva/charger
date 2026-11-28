import { Tabs } from 'expo-router';
import { Text } from 'react-native';
import { colors } from '@/lib/theme';

const icon = (glyph: string) => ({ color }: { color: string }) => <Text style={{ color, fontSize: 18 }}>{glyph}</Text>;

export default function TabsLayout() {
  return (
    <Tabs screenOptions={{ tabBarActiveTintColor: colors.brand, headerTitleStyle: { fontWeight: '800', color: colors.ink } }}>
      <Tabs.Screen name="index" options={{ title: 'Find', headerShown: false, tabBarIcon: icon('⌖') }} />
      <Tabs.Screen name="bookings" options={{ title: 'Bookings', tabBarIcon: icon('▤') }} />
      <Tabs.Screen name="host" options={{ title: 'Host', tabBarIcon: icon('⚡') }} />
      <Tabs.Screen name="account" options={{ title: 'Account', tabBarIcon: icon('◉') }} />
    </Tabs>
  );
}
