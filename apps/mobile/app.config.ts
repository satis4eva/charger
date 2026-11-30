import type { ExpoConfig } from 'expo/config';

const config: ExpoConfig = {
  name: 'EVShare',
  slug: 'dbs-group', // must match the project name on expo.dev; the app is called EVShare
  // Expo organisation that owns the project
  owner: process.env.EXPO_OWNER || 'dbs-group',
  scheme: 'charger', // charger://qr/<token> deep links from the QR sticker
  version: '0.1.0',
  orientation: 'portrait',
  userInterfaceStyle: 'light',
  icon: './assets/icon.png',
  splash: { image: './assets/splash.png', resizeMode: 'contain', backgroundColor: '#0b6b4f' },
  ios: {
    bundleIdentifier: 'io.dbsgroup.evshare',
    supportsTablet: false,
    config: { googleMapsApiKey: process.env.GOOGLE_MAPS_IOS_KEY },
    infoPlist: {
      NSLocationWhenInUseUsageDescription: 'EVShare uses your location to find chargers near you and to check you in when you arrive.',
      NSCameraUsageDescription: 'EVShare uses the camera to photograph your dashboard battery level and scan charger QR codes.',
      NSFaceIDUsageDescription: 'Confirm bookings and payments with Face ID.',
    },
  },
  android: {
    package: 'io.dbsgroup.evshare',
    googleServicesFile: './google-services.json',
    adaptiveIcon: { foregroundImage: './assets/adaptive-icon.png', backgroundColor: '#0b6b4f' },
    config: { googleMaps: { apiKey: process.env.GOOGLE_MAPS_ANDROID_KEY } },
    permissions: ['ACCESS_FINE_LOCATION', 'CAMERA', 'USE_BIOMETRIC'],
  },
  plugins: [
    'expo-router',
    'expo-secure-store',
    'expo-local-authentication',
    ['expo-location', { locationWhenInUsePermission: 'EVShare uses your location to find chargers near you and to check you in.' }],
    ['expo-camera', { cameraPermission: 'EVShare uses the camera for dashboard photos and QR codes.' }],
    ['expo-notifications', { color: '#0b6b4f' }],
    // Google Play requires new apps to target Android API level 36.
    ['expo-build-properties', { android: { compileSdkVersion: 35, targetSdkVersion: 36, buildToolsVersion: '35.0.0' } }],
  ],
  extra: {
    // Without a Google Maps key the Android map would crash the app, so the Find tab shows a list instead.
    hasAndroidMapsKey: Boolean(process.env.GOOGLE_MAPS_ANDROID_KEY),
    apiUrl: process.env.EXPO_PUBLIC_API_URL ?? 'https://api.charger.dbsgroup.io',
    webUrl: process.env.EXPO_PUBLIC_WEB_URL ?? 'https://charger.dbsgroup.io',
    eas: { projectId: '59233467-ab36-41d0-8c9c-db3819185ae6' },
  },
};

export default config;
