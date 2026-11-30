import type { BookingMode, BookingStatus, Connector, PricingRule, Role, WeeklyRule } from '@charger/core';

// ---------- Types returned by the API ----------

export interface User {
  id: string;
  email: string;
  phone: string | null;
  firstName: string;
  lastName: string;
  avatarUrl: string | null;
  roles: Role[];
  kycStatus: 'NOT_STARTED' | 'PENDING' | 'VERIFIED' | 'REJECTED';
  payoutsEnabled: boolean;
  phoneVerified: boolean;
  referralCode?: string;
  unreadNotifications?: number;
  autoPayout?: boolean;
}

export interface Tokens {
  accessToken: string;
  refreshToken: string;
  user: User;
}

export interface Vehicle {
  id: string;
  registration: string;
  make: string | null;
  model: string | null;
  connector: Connector;
  batteryKwh: number | null;
  maxAcKw: number | null;
  isDefault: boolean;
}

export interface HostSummary {
  id: string;
  firstName: string;
  avatarUrl: string | null;
  ratingAvg: number | null;
  ratingCount: number;
}

export interface ChargerCard {
  id: string;
  title: string;
  description: string | null;
  town: string;
  postcodeArea: string;
  lat: number;
  lng: number;
  connector: Connector;
  powerKw: number;
  make: string | null;
  model: string | null;
  photos: string[];
  parkingNotes: string | null;
  houseRules: string | null;
  instantBook: boolean;
  allowUnattended: boolean;
  modes: BookingMode[];
  minMinutes: number;
  maxMinutes: number;
  energySource: string | null;
  ratingAvg: number | null;
  ratingCount: number;
  status: string;
  pricing: PricingRule | null;
  host?: HostSummary;
  distanceM?: number;
}

export interface Review {
  id: string;
  stars: number;
  tags: string[];
  text: string | null;
  createdAt: string;
  author: { firstName: string; avatarUrl: string | null };
}

export interface ChargerDetail extends ChargerCard {
  availability: WeeklyRule[];
  reviews: Review[];
}

export interface Quote {
  chargerId: string;
  vehicleId: string;
  rule: PricingRule;
  estimateKwh: number;
  estimatePence: number;
  driverFeePence: number;
  totalPence: number;
  holdPence: number;
  effectivePencePerKwh: number | null;
}

export interface SessionInfo {
  checkedInAt: string | null;
  startedAt: string | null;
  endedAt: string | null;
  startPercent: number | null;
  endPercent: number | null;
  startPhotoUrl: string | null;
  endPhotoUrl: string | null;
  kwh: number | null;
  chargePence: number | null;
  settleAfter: string | null;
}

export interface BookingListItem {
  id: string;
  ref: string;
  status: BookingStatus;
  mode: BookingMode;
  start: string;
  end: string;
  estimateKwh: number;
  estimatePence: number;
  holdPence: number;
  charger: { id: string; title: string; town?: string; photos?: string[] };
  driver?: HostSummary;
  vehicle?: { registration: string; make: string | null; model: string | null };
  session: SessionInfo | null;
}

export interface BookingDetail extends BookingListItem {
  role: 'DRIVER' | 'HOST';
  driverNote: string | null;
  charger: {
    id: string;
    title: string;
    photos: string[];
    connector: Connector;
    powerKw: number;
    /** A smart charger is connected: no dashboard photos needed. */
    smart?: boolean;
    host: HostSummary;
    town: string;
    address: string | null;
    lat: number;
    lng: number;
    accessNotes: string | null;
    parkingNotes: string | null;
    houseRules: string | null;
  };
  driver: HostSummary;
  vehicle: Vehicle;
  payment: { authorisedPence: number; capturedPence: number; refundedPence: number; status: string; split: any } | null;
  dispute: { id: string; reason: string; status: string; resolution: string | null } | null;
  events: Array<{ id: string; from: BookingStatus | null; to: BookingStatus; note: string | null; createdAt: string }>;
  canReview: boolean;
}

export interface Message {
  id: string;
  senderId: string;
  body: string;
  attachments: string[];
  createdAt: string;
  readAt: string | null;
}

export interface Wallet {
  pendingPence: number;
  availablePence: number;
  paidOutPence: number;
  payouts: Array<{ id: string; amountPence: number; status: string; createdAt: string; paidAt: string | null }>;
  history: Array<{ id: string; account: string; amountPence: number; entry: { kind: string; ref: string; createdAt: string } }>;
}

export interface HostCharger {
  id: string;
  title: string;
  /** Set when a smart charger is connected over OCPP. */
  ocppId?: string | null;
  ocppLastSeenAt?: string | null;
  status: 'DRAFT' | 'PENDING_REVIEW' | 'LIVE' | 'PAUSED' | 'SUSPENDED';
  town: string;
  postcode: string;
  addressLine1: string;
  addressLine2: string | null;
  connector: Connector;
  powerKw: number;
  photos: string[];
  instantBook: boolean;
  allowUnattended: boolean;
  modes: BookingMode[];
  minMinutes: number;
  maxMinutes: number;
  qrToken: string;
  ratingAvg: number | null;
  ratingCount: number;
  pricing: (PricingRule & { peakStart?: string; peakEnd?: string; peakPricePence?: number }) | null;
  availability?: WeeklyRule[];
}

export class ApiError extends Error {
  readonly status: number;
  readonly code?: string;
  readonly details?: any;
  constructor(status: number, body: any) {
    super(body?.message ?? `Request failed (${status})`);
    this.status = status;
    this.code = body?.code;
    this.details = body;
  }
}

// ---------- Client ----------

export interface TokenStore {
  get(): Promise<{ accessToken: string; refreshToken: string } | null>;
  set(tokens: { accessToken: string; refreshToken: string } | null): Promise<void>;
}

type Query = Record<string, string | number | boolean | undefined | null>;

export function createApi(opts: { baseUrl: string; tokens: TokenStore; onSignedOut?: () => void }) {
  let refreshing: Promise<boolean> | null = null;

  async function refresh(): Promise<boolean> {
    const current = await opts.tokens.get();
    if (!current) return false;
    const res = await fetch(`${opts.baseUrl}/v1/auth/refresh`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ refreshToken: current.refreshToken }) });
    if (!res.ok) {
      await opts.tokens.set(null);
      opts.onSignedOut?.();
      return false;
    }
    const t = (await res.json()) as Tokens;
    await opts.tokens.set({ accessToken: t.accessToken, refreshToken: t.refreshToken });
    return true;
  }

  async function request<T>(method: string, path: string, body?: unknown, query?: Query, retry = true): Promise<T> {
    const qs = query
      ? '?' + Object.entries(query).filter(([, v]) => v !== undefined && v !== null && v !== '').map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`).join('&')
      : '';
    const t = await opts.tokens.get();
    const res = await fetch(`${opts.baseUrl}/v1${path}${qs}`, {
      method,
      headers: { 'Content-Type': 'application/json', ...(t ? { Authorization: `Bearer ${t.accessToken}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (res.status === 401 && retry && t) {
      refreshing ??= refresh().finally(() => (refreshing = null));
      if (await refreshing) return request<T>(method, path, body, query, false);
    }
    const text = await res.text();
    const data = text ? JSON.parse(text) : undefined;
    if (!res.ok) throw new ApiError(res.status, data);
    return data as T;
  }

  const get = <T>(p: string, q?: Query) => request<T>('GET', p, undefined, q);
  const post = <T>(p: string, b?: unknown) => request<T>('POST', p, b ?? {});
  const put = <T>(p: string, b: unknown) => request<T>('PUT', p, b);
  const patch = <T>(p: string, b: unknown) => request<T>('PATCH', p, b);
  const del = <T>(p: string) => request<T>('DELETE', p);

  async function signedIn(t: Tokens) {
    await opts.tokens.set({ accessToken: t.accessToken, refreshToken: t.refreshToken });
    return t.user;
  }

  return {
    auth: {
      register: async (b: { email: string; password: string; firstName: string; lastName: string; phone?: string; asHost?: boolean; referralCode?: string }) => signedIn(await post<Tokens>('/auth/register', b)),
      login: async (email: string, password: string) => signedIn(await post<Tokens>('/auth/login', { email, password })),
      sendOtp: (phone: string) => post<{ sent: boolean }>('/auth/otp/send', { phone }),
      verifyOtp: async (phone: string, code: string) => signedIn(await post<Tokens>('/auth/otp/verify', { phone, code })),
      social: async (provider: 'google' | 'apple', idToken: string, names?: { firstName?: string; lastName?: string }) => signedIn(await post<Tokens>('/auth/social', { provider, idToken, ...names })),
      logout: async () => {
        const t = await opts.tokens.get();
        if (t) await post('/auth/logout', { refreshToken: t.refreshToken }).catch(() => undefined);
        await opts.tokens.set(null);
      },
      sendPhoneCode: (phone: string) => post('/auth/phone/send', { phone }),
      verifyPhone: (phone: string, code: string) => post<User>('/auth/phone/verify', { phone, code }),
      isSignedIn: async () => Boolean(await opts.tokens.get()),
    },
    me: {
      get: () => get<User>('/me'),
      update: (b: Partial<Pick<User, 'firstName' | 'lastName' | 'avatarUrl' | 'autoPayout'>>) => patch<User>('/me', b),
      becomeHost: async () => signedIn(await post<Tokens>('/me/become-host')),
      registerPushToken: (token: string) => post('/me/push-token', { token }),
      notifications: () => get<Array<{ id: string; type: string; title: string; body: string; data: any; readAt: string | null; createdAt: string }>>('/me/notifications'),
      readNotifications: () => post('/me/notifications/read'),
      deleteAccount: () => del('/me'),
      vehicles: () => get<Vehicle[]>('/me/vehicles'),
      lookupVehicle: (reg: string) => get<{ registration: string; make: string | null; model: string | null; connector: Connector | null; batteryKwh: number | null }>(`/me/vehicles/lookup/${encodeURIComponent(reg)}`),
      addVehicle: (b: Partial<Vehicle> & { registration: string }) => post<Vehicle>('/me/vehicles', b),
      updateVehicle: (id: string, b: Partial<Vehicle>) => patch<Vehicle>(`/me/vehicles/${id}`, b),
      removeVehicle: (id: string) => del(`/me/vehicles/${id}`),
      cards: () => get<Array<{ id: string; brand: string; last4: string; expMonth: number; expYear: number; isDefault: boolean }>>('/me/cards'),
      startCardSetup: () => post<{ setupId: string; clientSecret?: string; hostedUrl?: string }>('/me/cards/setup'),
    },
    chargers: {
      search: (q: { lat: number; lng: number; radiusM?: number; connector?: Connector; minPowerKw?: number; maxPricePence?: number; instantOnly?: boolean; mode?: BookingMode; start?: string; end?: string; minRating?: number }) =>
        get<ChargerCard[]>('/chargers/search', q),
      get: (id: string) => get<ChargerDetail>(`/chargers/${id}`),
      busy: (id: string, from?: string, to?: string) => get<Array<{ start: string; end: string }>>(`/chargers/${id}/busy`, { from, to }),
      byQr: (token: string) => get<ChargerCard>(`/chargers/qr/${token}`),
      postcode: (pc: string) => get<{ postcode: string; lat: number; lng: number; town: string | null }>(`/lookup/postcode/${encodeURIComponent(pc)}`),
      rateCalculator: (tariffPencePerKwh: number, marginPencePerKwh?: number) => get<{ suggestedPencePerKwh: number; hostKeepsPencePerKwh: number; note: string }>('/tools/rate-calculator', { tariffPencePerKwh, marginPencePerKwh }),
    },
    community: {
      map: (q: { type?: 'both' | 'hosts' | 'drivers'; lat?: number; lng?: number; miles?: number }) => get<CommunityMap>('/community-map', q),
      myRequest: () => get<{ request: ChargingRequest | null }>('/me/charging-request'),
      setRequest: (b: { postcode: string; note?: string }) => put<ChargingRequest & { nearbyHosts: number }>('/me/charging-request', b),
      removeRequest: () => del('/me/charging-request'),
    },
    publicChargers: {
      search: (q: { lat: number; lng: number; radiusM?: number; connector?: Connector; minPowerKw?: number; limit?: number }) => get<PublicChargerCard[]>('/public-chargers/search', q),
      get: (id: string) => get<PublicChargerDetail>(`/public-chargers/${encodeURIComponent(id)}`),
      stats: () => get<{ total: number; areas: number; regions: number; lastImport: string | null; providers: Array<{ provider: string; licence: string | null; count: number }> }>('/public-chargers/stats'),
      regions: () => get<Array<{ region: string; slug: string; count: number; areas: number }>>('/public-chargers/regions'),
      region: (slug: string) => get<{ region: string; slug: string; total: number; areas: Array<{ area: string; slug: string; count: number; rapid: number }> }>(`/public-chargers/regions/${slug}`),
      areas: () => get<Array<{ area: string; slug: string; region: string; regionSlug: string; count: number }>>('/public-chargers/areas'),
      area: (slug: string) => get<PublicArea>(`/public-chargers/areas/${slug}`),
      import: () => post<{ started: boolean }>('/public-chargers/import'),
    },
    bookings: {
      quote: (b: { chargerId: string; vehicleId: string; start: string; end: string; startPercent?: number }) => post<Quote>('/bookings/quote', b),
      create: (b: { chargerId: string; vehicleId: string; start: string; end: string; mode: BookingMode; note?: string; startPercent?: number }) => post<BookingDetail>('/bookings', b),
      list: (scope: 'upcoming' | 'past') => get<BookingListItem[]>('/bookings', { scope }),
      get: (id: string) => get<BookingDetail>(`/bookings/${id}`),
      cancel: (id: string, reason?: string) => post<{ ok: boolean; feePence: number }>(`/bookings/${id}/cancel`, { reason }),
      checkIn: (id: string, b: { lat?: number; lng?: number; accuracyM?: number; qrToken?: string }) => post(`/bookings/${id}/session/check-in`, b),
      start: (id: string, b: { photoUrl?: string; percent?: number }) => post<{ ok: boolean; startPercent: number | null; readFromPhoto: boolean; smartCharger?: boolean; remoteStarted?: boolean }>(`/bookings/${id}/session/start`, b),
      end: (id: string, b: { photoUrl?: string; percent?: number }) => post<{ ok: boolean; kwh: number; split: { driverTotalPence: number; hostNetPence: number } }>(`/bookings/${id}/session/end`, b),
      messages: (id: string) => get<Message[]>(`/bookings/${id}/messages`),
      sendMessage: (id: string, body: string, attachments?: string[]) => post<Message>(`/bookings/${id}/messages`, { body, attachments }),
      review: (id: string, b: { stars: number; tags?: string[]; text?: string }) => post(`/bookings/${id}/review`, b),
      dispute: (id: string, b: { reason: string; description: string; evidence?: string[] }) => post(`/bookings/${id}/dispute`, b),
      createPlan: (b: { chargerId: string; vehicleId: string; daysOfWeek: number[]; startTime: string; durationMinutes: number; activeFrom: string }) => post('/plans', b),
      cancelPlan: (id: string) => post(`/plans/${id}/cancel`),
    },
    host: {
      chargers: () => get<HostCharger[]>('/host/chargers'),
      charger: (id: string) => get<HostCharger>(`/host/chargers/${id}`),
      createCharger: (b: Record<string, unknown>) => post<HostCharger>('/host/chargers', b),
      updateCharger: (id: string, b: Record<string, unknown>) => patch<HostCharger>(`/host/chargers/${id}`, b),
      setPricing: (id: string, b: Record<string, unknown>) => put(`/host/chargers/${id}/pricing`, b),
      setAvailability: (id: string, rules: WeeklyRule[]) => put(`/host/chargers/${id}/availability`, { rules }),
      addBlackout: (id: string, b: { start: string; end: string; reason?: string }) => post(`/host/chargers/${id}/blackouts`, b),
      publish: (id: string) => post<HostCharger>(`/host/chargers/${id}/publish`),
      pause: (id: string) => post<HostCharger>(`/host/chargers/${id}/pause`),
      smartStatus: (id: string) => get<SmartChargerStatus>(`/host/chargers/${id}/ocpp`),
      connectSmart: (id: string) => post<{ url: string; identity: string; password: string }>(`/host/chargers/${id}/ocpp`),
      disconnectSmart: (id: string) => del(`/host/chargers/${id}/ocpp`),
      bookings: (scope: 'requests' | 'upcoming' | 'past') => get<BookingListItem[]>('/host/bookings', { scope }),
      approve: (id: string) => post<BookingDetail>(`/host/bookings/${id}/approve`),
      decline: (id: string, reason?: string) => post(`/host/bookings/${id}/decline`, { reason }),
      approvePlan: (id: string) => post(`/host/plans/${id}/approve`),
      wallet: () => get<Wallet>('/me/wallet'),
      earnings: (year?: number) => get<Array<{ month: number; pence: number }>>('/me/earnings', { year }),
      withdraw: (amountPence?: number) => post('/me/payouts', { amountPence }),
      startPayouts: () => post<{ payeeId: string; onboardingUrl?: string; kyc: string; payoutsEnabled: boolean; requirements: string[] }>('/me/payouts/onboarding'),
      payoutStatus: () => get<{ kyc: string; payoutsEnabled: boolean; requirements: string[] }>('/me/payouts/status'),
    },
    uploads: {
      /** Get a signed URL, upload the file to it, and return the public URL to send to the API. */
      upload: async (kind: 'charger' | 'dashboard' | 'avatar' | 'evidence' | 'chat', file: Blob, contentType: string) => {
        const s = await post<{ uploadUrl: string | null; publicUrl: string }>('/uploads/sign', { kind, contentType });
        if (s.uploadUrl) {
          const r = await fetch(s.uploadUrl, { method: 'PUT', headers: { 'Content-Type': contentType }, body: file });
          if (!r.ok) throw new Error('Upload failed');
        }
        return s.publicUrl;
      },
    },
    admin: {
      stats: (days?: number) => get<any>('/admin/stats', { days }),
      users: (q?: string, role?: Role) => get<any[]>('/admin/users', { q, role }),
      user: (id: string) => get<any>(`/admin/users/${id}`),
      suspend: (id: string, reason?: string) => post(`/admin/users/${id}/suspend`, { reason }),
      unsuspend: (id: string) => post(`/admin/users/${id}/unsuspend`),
      chargers: (status?: string, q?: string) => get<any[]>('/admin/chargers', { status, q }),
      setChargerStatus: (id: string, status: 'LIVE' | 'PAUSED' | 'SUSPENDED', note?: string) => patch(`/admin/chargers/${id}/status`, { status, note }),
      bookings: (status?: string, q?: string) => get<any[]>('/admin/bookings', { status, q }),
      booking: (id: string) => get<any>(`/admin/bookings/${id}`),
      disputes: () => get<any[]>('/admin/disputes'),
      resolveDispute: (id: string, resolution: string, refundPence: number) => post(`/admin/disputes/${id}/resolve`, { resolution, refundPence }),
      payouts: (status?: string) => get<any[]>('/admin/payouts', { status }),
      ledger: () => get<{ accounts: Array<{ account: string; pence: number }>; balanced: boolean }>('/admin/ledger/summary'),
    },
  };
}

export type Api = ReturnType<typeof createApi>;

export const BOOKING_STATUS_LABEL: Record<BookingStatus, string> = {
  REQUESTED: 'Waiting for host',
  CONFIRMED: 'Confirmed',
  DECLINED: 'Declined',
  EXPIRED: 'Expired',
  CANCELLED: 'Cancelled',
  CHECKED_IN: 'Checked in',
  CHARGING: 'Charging',
  COMPLETED: 'Completed',
  DISPUTED: 'Query open',
  SETTLED: 'Paid',
};

// ---- Smart chargers (OCPP) ----
export type SmartChargerStatus =
  | { enabled: false }
  | {
      enabled: true;
      url: string;
      identity: string;
      connected: boolean;
      online: boolean;
      lastSeenAt: string | null;
      status: string | null;
      vendor: string | null;
      model: string | null;
      charging: { since: string; kwh: number; powerKw: number | null } | null;
    };

// ---- Community map ----
export type CommunityPoint = { kind: 'host' | 'driver'; id: string; lat: number; lng: number; label: string; detail: string; chargerId?: string };
export type CommunityMap = { hosts: number; drivers: number; points: CommunityPoint[] };
export type ChargingRequest = { postcode: string; area: string | null; note: string | null; createdAt: string };

// ---- Public charge points (Open Charge Map data) ----
export type PublicChargerCard = {
  id: string;
  name: string;
  address: string | null;
  town: string | null;
  postcode: string | null;
  lat: number;
  lng: number;
  operator: string | null;
  connectors: Connector[];
  maxPowerKw: number | null;
  points: number;
  usageCost: string | null;
  operational: boolean;
  distanceM?: number;
};

export type PublicChargerDetail = PublicChargerCard & {
  area: string | null;
  areaSlug: string | null;
  region: string | null;
  regionSlug: string | null;
  usageType: string | null;
  status: string | null;
  connections: Array<{ type: string; connector: Connector | null; powerKw: number | null; quantity: number }>;
  dataProvider: string | null;
  dataLicence: string | null;
  sourceUpdatedAt: string | null;
  updatedAt: string;
  sourceUrl: string;
  nearby: PublicChargerCard[];
};

export type PublicArea = {
  area: string;
  slug: string;
  region: string;
  regionSlug: string;
  count: number;
  lat: number;
  lng: number;
  bySpeed: { slow: number; fast: number; rapid: number; ultra: number };
  operators: Array<{ operator: string; count: number }>;
  chargers: PublicChargerCard[];
};

export const PUBLIC_DATA_ATTRIBUTION =
  'Public charge point data © Open Charge Map contributors (CC BY 4.0) and its data providers. Contains public sector information licensed under the Open Government Licence v2.0';

/** "Rapid · 50 kW" style label for a public charge point's top speed. */
export function speedLabel(kw: number | null): string {
  if (!kw) return 'Speed unknown';
  const band = kw >= 100 ? 'Ultra-rapid' : kw >= 25 ? 'Rapid' : kw >= 7 ? 'Fast' : 'Slow';
  return `${band} · ${kw % 1 ? kw.toFixed(1) : kw} kW`;
}

export const CONNECTOR_LABEL: Record<Connector, string> = {
  TYPE2_SOCKET: 'Type 2 socket (bring your cable)',
  TYPE2_TETHERED: 'Type 2 tethered cable',
  CCS: 'CCS (rapid)',
  CHADEMO: 'CHAdeMO',
  TYPE1: 'Type 1',
};

export function priceLabel(rule: PricingRule | null): string {
  if (!rule) return 'Price not set';
  const p = (rule.pricePence / 100).toFixed(2);
  return rule.type === 'KWH' ? `£${p}/kWh` : rule.type === 'HOUR' ? `£${p}/hour` : `£${p} per session`;
}
