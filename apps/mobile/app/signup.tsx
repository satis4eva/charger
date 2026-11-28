import { router } from 'expo-router';
import { useState, type ComponentProps } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Switch, Text, TextInput, View } from 'react-native';
import { Button, ErrorText } from '@/components/ui';
import { api } from '@/lib/api';
import { colors, s } from '@/lib/theme';

export default function Signup() {
  const [f, setF] = useState({ firstName: '', lastName: '', email: '', phone: '', password: '' });
  const [asHost, setAsHost] = useState(false);
  const [terms, setTerms] = useState(false);
  const [error, setError] = useState<unknown>();
  const [busy, setBusy] = useState(false);
  const field = (k: keyof typeof f, label: string, props: Partial<ComponentProps<typeof TextInput>> = {}) => (
    <View>
      <Text style={s.label}>{label}</Text>
      <TextInput style={s.input} value={f[k]} onChangeText={(v) => setF({ ...f, [k]: v })} {...props} />
    </View>
  );

  return (
    <KeyboardAvoidingView style={s.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={[s.pad, { gap: 12 }]} keyboardShouldPersistTaps="handled">
        <Text style={s.soft}>One account to charge your car and share your charger.</Text>
        {field('firstName', 'First name', { autoComplete: 'given-name' })}
        {field('lastName', 'Last name', { autoComplete: 'family-name' })}
        {field('email', 'Email', { keyboardType: 'email-address', autoCapitalize: 'none', autoComplete: 'email' })}
        {field('phone', 'Mobile number', { keyboardType: 'phone-pad', autoComplete: 'tel' })}
        {field('password', 'Password (8+ characters)', { secureTextEntry: true, autoComplete: 'new-password' })}
        <View style={s.between}>
          <Text style={s.body}>I have a charger to share</Text>
          <Switch value={asHost} onValueChange={setAsHost} trackColor={{ true: colors.brand }} />
        </View>
        <View style={s.between}>
          <Text style={[s.soft, { flex: 1 }]}>I agree to the Terms and Privacy policy</Text>
          <Switch value={terms} onValueChange={setTerms} trackColor={{ true: colors.brand }} />
        </View>
        <ErrorText error={error} />
        <Button
          title="Create account"
          loading={busy}
          disabled={!terms}
          onPress={async () => {
            setBusy(true);
            setError(undefined);
            try {
              await api.auth.register({ ...f, phone: f.phone || undefined, asHost });
              router.back();
              router.push('/vehicles');
            } catch (e) {
              setError(e);
            } finally {
              setBusy(false);
            }
          }}
        />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
