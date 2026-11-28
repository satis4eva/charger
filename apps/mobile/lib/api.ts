import { createApi, type TokenStore } from '@charger/api-client';
import Constants from 'expo-constants';
import * as SecureStore from 'expo-secure-store';

const KEY = 'charger.tokens';
const listeners = new Set<() => void>();

/** Tokens live in the phone's secure keychain / keystore. */
const secureTokens: TokenStore = {
  async get() {
    const raw = await SecureStore.getItemAsync(KEY);
    return raw ? JSON.parse(raw) : null;
  },
  async set(tokens) {
    if (tokens) await SecureStore.setItemAsync(KEY, JSON.stringify(tokens));
    else await SecureStore.deleteItemAsync(KEY);
    listeners.forEach((l) => l());
  },
};

export const API_URL: string = (Constants.expoConfig?.extra?.apiUrl as string) ?? 'http://localhost:4000';

export const WEB_URL: string = (Constants.expoConfig?.extra?.webUrl as string) ?? 'http://localhost:3000';

export const api = createApi({ baseUrl: API_URL, tokens: secureTokens, onSignedOut: () => listeners.forEach((l) => l()) });

export function onAuthChange(fn: () => void) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export async function accessToken() {
  return (await secureTokens.get())?.accessToken ?? '';
}
