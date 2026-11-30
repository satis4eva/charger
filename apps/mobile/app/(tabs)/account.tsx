import { router } from 'expo-router';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';
import { Button, Card } from '@/components/ui';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { colors, s } from '@/lib/theme';

function Item({ label, onPress, danger }: { label: string; onPress: () => void; danger?: boolean }) {
  return (
    <Pressable onPress={onPress} style={{ paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: '#eef2f0' }}>
      <Text style={{ fontSize: 15, color: danger ? colors.danger : colors.ink }}>{label}</Text>
    </Pressable>
  );
}

export default function Account() {
  const { user, logout } = useAuth();

  if (!user) {
    return (
      <View style={[s.screen, s.pad, { justifyContent: 'center', gap: 12 }]}>
        <Button title="Sign in" onPress={() => router.push('/login')} />
        <Button title="Create an account" variant="secondary" onPress={() => router.push('/signup')} />
      </View>
    );
  }

  return (
    <ScrollView style={s.screen} contentContainerStyle={[s.pad, { gap: 14 }]}>
      <Card>
        <Text style={s.h2}>{user.firstName} {user.lastName}</Text>
        <Text style={s.soft}>{user.email}</Text>
        <Text style={s.soft}>{user.phone ?? 'No phone number'}{user.phone && user.phoneVerified ? ' ✓' : ''}</Text>
        {!user.phoneVerified && (
          <Pressable onPress={() => router.push('/verify-phone')} style={{ marginTop: 8, backgroundColor: colors.warnSoft, borderRadius: 10, padding: 10 }}>
            <Text style={{ color: colors.warn, fontWeight: '700' }}>Verify your phone number →</Text>
          </Pressable>
        )}
        {user.referralCode && <Text style={[s.faint, { marginTop: 6 }]}>Invite friends with code {user.referralCode}</Text>}
      </Card>
      <Card style={{ paddingVertical: 0 }}>
        <Item label="Your cars and payment card" onPress={() => router.push('/vehicles')} />
        <Item label="Looking for charging? Add yourself to the map" onPress={() => router.push('/charging-request')} />
        <Item label="Scan a charger QR code" onPress={() => router.push('/scan')} />
        <Item label="Sign out" onPress={logout} />
        <Item
          label="Delete my account"
          danger
          onPress={() =>
            Alert.alert('Delete account?', 'This removes your personal details. Records we must keep by law (payments) are kept anonymously.', [
              { text: 'Cancel', style: 'cancel' },
              {
                text: 'Delete',
                style: 'destructive',
                onPress: async () => {
                  try {
                    await api.me.deleteAccount();
                    await logout();
                  } catch (e) {
                    Alert.alert('Could not delete', (e as Error).message);
                  }
                },
              },
            ])
          }
        />
      </Card>
      <Text style={[s.faint, { textAlign: 'center' }]}>Powered by dbsgroup.io</Text>
    </ScrollView>
  );
}
