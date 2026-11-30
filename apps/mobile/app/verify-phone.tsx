import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, Text, TextInput } from 'react-native';
import { Button, Card, ErrorText } from '@/components/ui';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { colors, s } from '@/lib/theme';

export default function VerifyPhone() {
  const { user, reload } = useAuth();
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>();

  const run = async (fn: () => Promise<unknown>) => {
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

  if (user?.phoneVerified) {
    return (
      <ScrollView style={s.screen} contentContainerStyle={[s.pad, { gap: 14 }]}>
        <Card><Text style={[s.body, { color: colors.brand, fontWeight: '700' }]}>✓ {user.phone} is verified.</Text></Card>
        <Button title="Done" onPress={() => router.back()} />
      </ScrollView>
    );
  }

  return (
    <ScrollView style={s.screen} contentContainerStyle={[s.pad, { gap: 14 }]} keyboardShouldPersistTaps="handled">
      <Text style={s.soft}>We text you about bookings, and hosts need a verified number before their charger can go live. Your number is never shown to other users.</Text>
      <Card style={{ gap: 10 }}>
        <Text style={s.label}>Mobile number</Text>
        <TextInput style={s.input} keyboardType="phone-pad" autoComplete="tel" placeholder="07…" value={phone} onChangeText={(t) => { setPhone(t); setSent(false); }} />
        {sent && (
          <>
            <Text style={s.label}>Code from the text</Text>
            <TextInput style={[s.input, { letterSpacing: 6 }]} keyboardType="number-pad" autoComplete="sms-otp" textContentType="oneTimeCode" maxLength={6} placeholder="123456" value={code} onChangeText={(t) => setCode(t.replace(/\D/g, ''))} />
          </>
        )}
        <ErrorText error={error} />
        <Button
          title={sent ? 'Verify' : 'Text me a code'}
          loading={busy}
          onPress={() =>
            sent
              ? run(async () => { await api.auth.verifyPhone(phone, code); await reload(); })
              : run(async () => { await api.auth.sendPhoneCode(phone); setSent(true); })
          }
        />
        {sent && <Button title="Send the code again" variant="secondary" onPress={() => run(() => api.auth.sendPhoneCode(phone))} />}
      </Card>
    </ScrollView>
  );
}
