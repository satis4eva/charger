'use client';

import { createApi, type TokenStore } from '@charger/api-client';

const KEY = 'charger.tokens';

const browserTokens: TokenStore = {
  async get() {
    if (typeof window === 'undefined') return null;
    try {
      const raw = window.localStorage.getItem(KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  },
  async set(tokens) {
    if (typeof window === 'undefined') return;
    try {
      if (tokens) window.localStorage.setItem(KEY, JSON.stringify(tokens));
      else window.localStorage.removeItem(KEY);
    } catch {
      /* storage unavailable (private mode) — stay signed in for this tab only */
    }
    window.dispatchEvent(new Event('charger-auth'));
  },
};

export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';

export const api = createApi({
  baseUrl: API_URL,
  tokens: browserTokens,
  onSignedOut: () => window.dispatchEvent(new Event('charger-auth')),
});
