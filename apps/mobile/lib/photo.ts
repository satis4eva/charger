import * as ImagePicker from 'expo-image-picker';
import { api } from './api';

/** Take a photo with the camera and upload it. Returns the public URL, or null if cancelled. */
export async function takeAndUpload(kind: 'dashboard' | 'evidence' | 'charger'): Promise<string | null> {
  const perm = await ImagePicker.requestCameraPermissionsAsync();
  if (!perm.granted) throw new Error('Camera access is needed for the dashboard photo. Turn it on in Settings.');
  const shot = await ImagePicker.launchCameraAsync({ quality: 0.6, allowsEditing: false });
  if (shot.canceled || !shot.assets[0]) return null;
  const asset = shot.assets[0];
  const blob = await (await fetch(asset.uri)).blob();
  return api.uploads.upload(kind, blob, asset.mimeType ?? 'image/jpeg');
}
