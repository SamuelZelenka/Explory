import type { ExpoConfig } from 'expo/config';

const config: ExpoConfig = {
  name: 'Explory',
  slug: 'explory',
  version: '1.0.0',
  orientation: 'portrait',
  icon: './assets/icon.png',
  userInterfaceStyle: 'light',
  scheme: 'explory',
  ios: {
    supportsTablet: true,
    bundleIdentifier: 'app.explory.mobile',
    infoPlist: {
      NSLocationWhenInUseUsageDescription:
        'Explory uses your location to show your current hex, home tile, and activities.',
    },
  },
  android: {
    package: 'app.explory.mobile',
    adaptiveIcon: {
      backgroundColor: '#E6F4FE',
      foregroundImage: './assets/android-icon-foreground.png',
      backgroundImage: './assets/android-icon-background.png',
      monochromeImage: './assets/android-icon-monochrome.png',
    },
    permissions: ['ACCESS_COARSE_LOCATION', 'ACCESS_FINE_LOCATION'],
    predictiveBackGestureEnabled: false,
  },
  web: {
    favicon: './assets/favicon.png',
  },
  plugins: [
    [
      'expo-location',
      {
        locationWhenInUsePermission:
          'Explory uses your location to show your current hex, home tile, and activities.',
        isIosBackgroundLocationEnabled: false,
        isAndroidBackgroundLocationEnabled: false,
      },
    ],
  ],
};

export default config;
