import { Link, router } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { Button, ErrorText } from '@/components/ui';
import { api } from '@/lib/api';
import { colors, s } from '@/lib/theme';

export default function Login() {
  const [mode, setMode] = useState<'phone' | 'email'>('phone');
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<unknown>();
  const [busy, setBusy] = useState(false);

  async function run(fn: () => Promise<unknown>, close = true) {
    setBusy(true);
    setError(undefined);
    try {
      await fn();
      if (close) router.back();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView style={s.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={[s.pad, { gap: 14 }]} keyboardShouldPersistTaps="handled">
        <View style={{ flexDirection: 'row', backgroundColor: colors.brandSoft, borderRadius: 12, padding: 4 }}>
          {(['phone', 'email'] as const).map((m) => (
            <Pressable key={m} onPress={() => setMode(m)} style={{ flex: 1, padding: 10, borderRadius: 10, backgroundColor: mode === m ? '#fff' : 'transparent', alignItems: 'center' }}>
              <Text style={{ fontWeight: '700', color: mode === m ? colors.ink : colors.inkSoft }}>{m === 'phone' ? 'Phone code' : 'Email'}</Text>
            </Pressable>
          ))}
        </View>

        {mode === 'phone' ? (
          <>
            <Text style={s.label}>Mobile number</Text>
            <TextInput style={s.input} keyboardType="phone-pad" autoComplete="tel" placeholder="07…" value={phone} onChangeText={setPhone} />
            {sent && (
              <>
                <Text style={s.label}>6-digit code</Text>
                <TextInput style={[s.input, { letterSpacing: 8 }]} keyboardType="number-pad" autoComplete="one-time-code" maxLength={6} value={code} onChangeText={setCode} />
              </>
            )}
            <ErrorText error={error} />
            <Button
              title={sent ? 'Sign in' : 'Text me a code'}
              loading={busy}
              onPress={() => (sent ? run(() => api.auth.verifyOtp(phone, code)) : run(async () => { await api.auth.sendOtp(phone); setSent(true); }, false))}
            />
          </>
        ) : (
          <>
            <Text style={s.label}>Email</Text>
            <TextInput style={s.input} keyboardType="email-address" autoCapitalize="none" autoComplete="email" value={email} onChangeText={setEmail} />
            <Text style={s.label}>Password</Text>
            <TextInput style={s.input} secureTextEntry autoComplete="password" value={password} onChangeText={setPassword} />
            <ErrorText error={error} />
            <Button title="Sign in" loading={busy} onPress={() => run(() => api.auth.login(email, password))} />
          </>
        )}
        <Link href="/signup" replace style={{ textAlign: 'center', color: colors.brand, fontWeight: '700', marginTop: 8 }}>
          New here? Create an account
        </Link>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
