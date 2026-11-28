import { StyleSheet } from 'react-native';

export const colors = {
  brand: '#0b6b4f',
  brandDark: '#083f31',
  brandSoft: '#ecf8f3',
  brandLine: '#d0eee1',
  spark: '#f5b301',
  ink: '#14211c',
  inkSoft: '#4b5a54',
  inkFaint: '#8a9792',
  bg: '#f6f8f7',
  card: '#ffffff',
  danger: '#b42318',
  dangerSoft: '#fef3f2',
  warn: '#92400e',
  warnSoft: '#fffbeb',
};

export const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  pad: { padding: 16 },
  card: { backgroundColor: colors.card, borderRadius: 16, padding: 16, shadowColor: '#10281e', shadowOpacity: 0.06, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 2 },
  h1: { fontSize: 26, fontWeight: '800', color: colors.ink },
  h2: { fontSize: 18, fontWeight: '700', color: colors.ink },
  body: { fontSize: 15, color: colors.ink },
  soft: { fontSize: 14, color: colors.inkSoft },
  faint: { fontSize: 12, color: colors.inkFaint },
  row: { flexDirection: 'row', alignItems: 'center' },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  input: { backgroundColor: '#fff', borderWidth: 1, borderColor: '#d9e0dd', borderRadius: 12, paddingHorizontal: 12, paddingVertical: 12, fontSize: 15, color: colors.ink },
  label: { fontSize: 14, fontWeight: '600', color: colors.ink, marginBottom: 6 },
  chip: { backgroundColor: colors.brandSoft, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, alignSelf: 'flex-start' },
  chipText: { color: colors.brandDark, fontSize: 12, fontWeight: '600' },
});
