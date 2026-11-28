import NetInfo from '@react-native-community/netinfo';
import * as SecureStore from 'expo-secure-store';
import { api } from './api';

/**
 * Small outbox for host actions. If there's no signal at the driveway when a host taps
 * Accept, the action is saved and sent as soon as the phone is back online, instead of
 * failing with "Cannot connect to server" (seen in the Co Charger test).
 */
export type QueuedAction = { kind: 'approve'; bookingId: string } | { kind: 'decline'; bookingId: string; reason?: string };

const KEY = 'charger.outbox';

async function read(): Promise<QueuedAction[]> {
  const raw = await SecureStore.getItemAsync(KEY);
  return raw ? JSON.parse(raw) : [];
}

async function write(items: QueuedAction[]) {
  await SecureStore.setItemAsync(KEY, JSON.stringify(items));
}

async function send(a: QueuedAction) {
  if (a.kind === 'approve') await api.host.approve(a.bookingId);
  else await api.host.decline(a.bookingId, a.reason);
}

/** Try now; if offline or the request fails for network reasons, keep it for later. */
export async function enqueue(a: QueuedAction): Promise<'sent' | 'queued'> {
  const net = await NetInfo.fetch();
  if (net.isConnected) {
    try {
      await send(a);
      return 'sent';
    } catch (e) {
      if ((e as { status?: number }).status) throw e; // the server answered: a real error, don't retry
    }
  }
  await write([...(await read()), a]);
  return 'queued';
}

export async function flush() {
  const items = await read();
  if (!items.length) return;
  const left: QueuedAction[] = [];
  for (const a of items) {
    try {
      await send(a);
    } catch (e) {
      if (!(e as { status?: number }).status) left.push(a); // still offline
    }
  }
  await write(left);
}

export function startOutbox() {
  return NetInfo.addEventListener((s) => {
    if (s.isConnected) flush().catch(() => undefined);
  });
}

export async function pendingCount() {
  return (await read()).length;
}
