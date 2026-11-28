import { BOOKING_STATUS_LABEL } from '@charger/api-client';
import type { BookingStatus } from '@charger/core';
import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { colors, s } from '@/lib/theme';

export function Button({ title, onPress, variant = 'primary', disabled, loading, style }: { title: string; onPress: () => void; variant?: 'primary' | 'secondary' | 'danger'; disabled?: boolean; loading?: boolean; style?: StyleProp<ViewStyle> }) {
  const bg = variant === 'primary' ? colors.brand : '#fff';
  const fg = variant === 'primary' ? '#fff' : variant === 'danger' ? colors.danger : colors.ink;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        { backgroundColor: bg, borderRadius: 14, paddingVertical: 14, alignItems: 'center', borderWidth: variant === 'primary' ? 0 : 1, borderColor: variant === 'danger' ? '#fecdca' : '#d9e0dd', opacity: disabled ? 0.5 : pressed ? 0.85 : 1 },
        style,
      ]}
      accessibilityRole="button"
    >
      {loading ? <ActivityIndicator color={fg} /> : <Text style={{ color: fg, fontWeight: '700', fontSize: 15 }}>{title}</Text>}
    </Pressable>
  );
}

const STATUS_COLORS: Partial<Record<BookingStatus, [string, string]>> = {
  REQUESTED: [colors.warnSoft, colors.warn],
  CONFIRMED: [colors.brandSoft, colors.brandDark],
  CHECKED_IN: [colors.brandSoft, colors.brandDark],
  CHARGING: ['#f0f9ff', '#075985'],
  DISPUTED: [colors.dangerSoft, colors.danger],
};

export function StatusBadge({ status }: { status: BookingStatus }) {
  const [bg, fg] = STATUS_COLORS[status] ?? ['#f1f5f9', '#475569'];
  return (
    <View style={{ backgroundColor: bg, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 }}>
      <Text style={{ color: fg, fontSize: 12, fontWeight: '700' }}>{BOOKING_STATUS_LABEL[status]}</Text>
    </View>
  );
}

export function ErrorText({ error }: { error: unknown }) {
  if (!error) return null;
  const e = error as { message?: string; details?: { missing?: string[] } };
  return (
    <View style={{ backgroundColor: colors.dangerSoft, borderRadius: 12, padding: 12, marginVertical: 8 }}>
      <Text style={{ color: colors.danger, fontWeight: '600' }}>{e.message ?? 'Something went wrong.'}</Text>
      {e.details?.missing?.map((m) => <Text key={m} style={{ color: colors.danger }}>• {m}</Text>)}
    </View>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[s.card, style]}>{children}</View>;
}

export function Chip({ label }: { label: string }) {
  return (
    <View style={s.chip}>
      <Text style={s.chipText}>{label}</Text>
    </View>
  );
}

export function Row({ label, value, bold }: { label: string; value: string; bold?: boolean }) {
  return (
    <View style={[s.between, { paddingVertical: 3 }]}>
      <Text style={[s.soft, bold && { fontWeight: '700', color: colors.ink }]}>{label}</Text>
      <Text style={[s.body, bold && { fontWeight: '700' }]}>{value}</Text>
    </View>
  );
}
