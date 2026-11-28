import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { Platform } from 'react-native';
import { api } from './api';
import { enqueue } from './offline';

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowAlert: true, shouldPlaySound: true, shouldSetBadge: true }),
});

/**
 * Booking requests come with Accept / Decline buttons on the notification itself,
 * so hosts can answer without opening the app (the main problem in the Co Charger test).
 */
export async function setupNotificationCategories() {
  await Notifications.setNotificationCategoryAsync('booking_request', [
    { identifier: 'approve', buttonTitle: 'Accept', options: { opensAppToForeground: false } },
    { identifier: 'decline', buttonTitle: 'Decline', options: { opensAppToForeground: false, isDestructive: true } },
  ]);
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', { name: 'Bookings', importance: Notifications.AndroidImportance.HIGH, lightColor: '#0b6b4f' });
  }
}

export async function registerForPush() {
  if (!Device.isDevice) return;
  const existing = await Notifications.getPermissionsAsync();
  let status = existing.status;
  if (status !== 'granted') status = (await Notifications.requestPermissionsAsync()).status;
  if (status !== 'granted') return;
  const projectId = Constants.expoConfig?.extra?.eas?.projectId as string | undefined;
  const { data: token } = await Notifications.getExpoPushTokenAsync(projectId ? { projectId } : undefined);
  await api.me.registerPushToken(token);
}

/** Handle taps and Accept / Decline button presses. */
export function listenForNotificationResponses() {
  const sub = Notifications.addNotificationResponseReceivedListener(async (response) => {
    const data = response.notification.request.content.data as { bookingId?: string; planId?: string };
    const action = response.actionIdentifier;
    if (data.bookingId && action === 'approve') {
      await enqueue({ kind: 'approve', bookingId: data.bookingId });
      return;
    }
    if (data.bookingId && action === 'decline') {
      await enqueue({ kind: 'decline', bookingId: data.bookingId });
      return;
    }
    if (data.bookingId) router.push(`/booking/${data.bookingId}`);
  });
  return () => sub.remove();
}
