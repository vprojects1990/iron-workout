import { ExpoConfig, ConfigContext } from 'expo/config';

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: 'Iron Workout',
  slug: 'gym-track',
  version: '1.8.1',
  orientation: 'portrait',
  icon: './assets/images/icon.png',
  scheme: 'ironworkout',
  userInterfaceStyle: 'automatic',
  newArchEnabled: true,
  splash: {
    image: './assets/images/splash-icon.png',
    resizeMode: 'contain',
    backgroundColor: '#ffffff',
  },
  ios: {
    bundleIdentifier: 'com.vprojects1990.ironworkout',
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
    './plugins/withPodsDeploymentTarget',
    './plugins/withSceneLifecycle',
    [
      'expo-image-picker',
      {
        photosPermission:
          'This app uses your photo library to attach photos to your meals.',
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
    // When this build was made; shown in Settings. Evaluated at build time by expo-constants' build phase
    buildDate: new Date().toISOString(),
    router: {},
    eas: {
      projectId: 'd56f816f-d776-40af-addb-7b8f634351c4',
    },
  },
  owner: 'vira4783',
});
