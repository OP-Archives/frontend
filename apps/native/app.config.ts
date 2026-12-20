import type { ExpoConfig } from 'expo/config';

// EXPO_TV=1 builds the Android TV / Apple TV variant (see package.json "tv:*" scripts).
const isTV = process.env.EXPO_TV === '1';

// Filled in once by `npx eas-cli init` (copy the project ID it prints here).
const EAS_PROJECT_ID = '';

const config: ExpoConfig = {
  name: 'op archive',
  slug: 'op-archive',
  scheme: 'oparchive',
  version: '1.0.0',
  orientation: isTV ? 'landscape' : 'default',
  icon: './assets/icon.png',
  userInterfaceStyle: 'dark',
  backgroundColor: '#0a0a0f',
  ios: {
    supportsTablet: true,
    bundleIdentifier: 'tv.overpowered.archive',
  },
  android: {
    package: 'tv.overpowered.archive',
    adaptiveIcon: {
      backgroundColor: '#0a0a0f',
      foregroundImage: './assets/android-icon-foreground.png',
      backgroundImage: './assets/android-icon-background.png',
      monochromeImage: './assets/android-icon-monochrome.png',
    },
  },
  plugins: [
    'expo-video',
    [
      '@react-native-tvos/config-tv',
      {
        isTV,
        // Shown on the Android TV home row; replace with a 320x180 banner.
        androidTVBanner: './assets/icon.png',
      },
    ],
  ],
  extra: {
    apiBase: process.env.EXPO_PUBLIC_API_BASE,
    ...(EAS_PROJECT_ID ? { eas: { projectId: EAS_PROJECT_ID } } : {}),
  },
};

export default config;
