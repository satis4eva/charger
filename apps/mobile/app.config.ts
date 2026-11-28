import type { ExpoConfig } from 'expo/config';

const config: ExpoConfig = {
  name: 'Charger',
  slug: 'charger',
  scheme: 'charger', // charger://qr/<token> deep links from the QR sticker
  version: '0.1.0',
  orientation: 'portrait',
  userInterfaceStyle: 'light',
  icon: './assets/icon.png',
  splash: { image: './assets/splash.png', resizeMode: 'contain', backgroundColor: '#0b6b4f' },
  ios: {
    bundleIdentifier: 'io.dbsgroup.charger',
    supportsTablet: false,
    config: { googleMapsApiKey: process.env.GOOGLE_MAPS_IOS_KEY },
    infoPlist: {
      NSLocationWhenInUseUsageDescription: 'Charger uses your location to find chargers near you and to check you in when you arrive.',
      NSCameraUsageDescription: 'Charger uses the camera to photograph your dashboard battery level and scan charger QR codes.',
      NSFaceIDUsageDescription: 'Confirm bookings and payments with Face ID.',
    },
  },
  android: {
    package: 'io.dbsgroup.charger',
    adaptiveIcon: { foregroundImage: './assets/adaptive-icon.png', backgroundColor: '#0b6b4f' },
    config: { googleMaps: { apiKey: process.env.GOOGLE_MAPS_ANDROID_KEY } },
    permissions: ['ACCESS_FINE_LOCATION', 'CAMERA', 'USE_BIOMETRIC'],
  },
  plugins: [
    'expo-router',
    'expo-secure-store',
    'expo-local-authentication',
    ['expo-location', { locationWhenInUsePermission: 'Charger uses your location to find chargers near you and to check you in.' }],
    ['expo-camera', { cameraPermission: 'Charger uses the camera for dashboard photos and QR codes.' }],
    ['expo-notifications', { color: '#0b6b4f' }],
  ],
  extra: {
    apiUrl: process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:4000',
    webUrl: process.env.EXPO_PUBLIC_WEB_URL ?? 'http://localhost:3000',
    eas: { projectId: process.env.EAS_PROJECT_ID },
  },
};

export default config;
