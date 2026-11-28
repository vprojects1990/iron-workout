import { ExpoConfig, ConfigContext } from 'expo/config';

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: 'Workout Tracker',
  slug: 'gym-track',
  version: '1.3.2',
  orientation: 'portrait',
  icon: './assets/images/icon.png',
  scheme: 'gymtrack',
  userInterfaceStyle: 'automatic',
  newArchEnabled: true,
  splash: {
    image: './assets/images/splash-icon.png',
    resizeMode: 'contain',
    backgroundColor: '#ffffff',
  },
  ios: {
    bundleIdentifier: 'com.gymtrack.app',
    supportsTablet: true,
  },
  android: {
    package: 'com.gymtrack.app',
    adaptiveIcon: {
      foregroundImage: './assets/images/adaptive-icon.png',
      backgroundColor: '#ffffff',
    },
    edgeToEdgeEnabled: true,
    predictiveBackGestureEnabled: false,
  },
  web: {
    bundler: 'metro',
    output: 'static',
    favicon: './assets/images/favicon.png',
  },
  plugins: [
    'expo-router',
    'expo-sqlite',
    [
      'expo-image-picker',
      {
        photosPermission:
          'This app uses your photo library to attach meal photos and feedback screenshots.',
        cameraPermission: false,
        microphonePermission: false,
      },
    ],
  ],
  experiments: {
    typedRoutes: true,
  },
  extra: {
    usdaApiKey: process.env.USDA_API_KEY ?? '',
    router: {},
    eas: {
      projectId: 'd56f816f-d776-40af-addb-7b8f634351c4',
    },
  },
  owner: 'vira4783',
});
