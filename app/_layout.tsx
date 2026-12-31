import { LaunchTransition } from '@/components/animations/LaunchTransition';
import Ionicons from '@expo/vector-icons/Ionicons';
import FontAwesome from '@expo/vector-icons/FontAwesome';
import { DarkTheme, DefaultTheme, ThemeProvider as NavigationThemeProvider } from '@react-navigation/native';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useState } from 'react';
import 'react-native-reanimated';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { useColorScheme } from '@/components/useColorScheme';
import { DatabaseProvider, useDatabase } from '@/contexts/DatabaseContext';
import { ThemeProvider } from '@/contexts/ThemeContext';
import { ActiveWorkoutProvider } from '@/contexts/ActiveWorkoutContext';
import { View, Text } from '@/components/Themed';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { installGlobalErrorHandlers } from '@/utils/errorLog';
import { installForegroundNotificationHandler } from '@/utils/restNotification';
import { installLifecycleLog, logRootMount } from '@/utils/lifecycleLog';
import { logEvent } from '@/utils/errorLog';

// expo-router renders this when the layout or its providers throw; it logs the error and shows the fallback
export { RouteErrorBoundary as ErrorBoundary } from '@/components/ErrorBoundary';

// The index redirect opens the tabs. Preloading them here mounts two copies of every dashboard.

// Record uncaught errors and unhandled promise rejections to the on-device error log
installGlobalErrorHandlers();
installForegroundNotificationHandler();
installLifecycleLog();

void SplashScreen.preventAutoHideAsync();

// If the database still isn't ready after this long, drop the splash and say so
const SLOW_START_MS = 8000;

export default function RootLayout() {
  const [loaded, error] = useFonts({
    // DM Sans font family - for display and body text
    'DMSans-Regular': require('../assets/fonts/DMSans-Regular.ttf'),
    'DMSans-Medium': require('../assets/fonts/DMSans-Medium.ttf'),
    'DMSans-SemiBold': require('../assets/fonts/DMSans-SemiBold.ttf'),
    'DMSans-Bold': require('../assets/fonts/DMSans-Bold.ttf'),
    // SpaceMono - for monospace numbers
    SpaceMono: require('../assets/fonts/SpaceMono-Regular.ttf'),
    // FontAwesome - for icons
    ...FontAwesome.font,
    ...Ionicons.font,
  });

  useEffect(() => {
    if (error) {
      void SplashScreen.hideAsync();
      throw error;
    }
  }, [error]);

  useEffect(() => {
    logRootMount();
  }, []);

  if (!loaded) {
    return null;
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <DatabaseProvider>
        <DatabaseReadyGate />
      </DatabaseProvider>
    </GestureHandlerRootView>
  );
}

// Waits for the database before rendering ThemeProvider. The splash stays up until then,
// so a launch goes straight from the navy splash to the app with no blank screen between.
function DatabaseReadyGate() {
  const { isReady, error } = useDatabase();
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    if (isReady) return;
    if (error) {
      void SplashScreen.hideAsync();
      return;
    }
    const timer = setTimeout(() => {
      logEvent('lifecycle', `Database not ready after ${SLOW_START_MS / 1000}s`);
      setSlow(true);
      void SplashScreen.hideAsync();
    }, SLOW_START_MS);
    return () => clearTimeout(timer);
  }, [isReady, error]);

  if (error) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
        <Text>Database error: {error.message}</Text>
      </View>
    );
  }

  if (!isReady) {
    // Normally the splash covers this. Only seen if starting takes unusually long
    return slow ? (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
        <Text>Still starting…</Text>
      </View>
    ) : null;
  }

  // Database is ready, now we can use ThemeProvider and ActiveWorkoutProvider
  return (
    <ThemeProvider>
      <ActiveWorkoutProvider>
        <ErrorBoundary>
          <LaunchTransition skip={slow}>
            <RootLayoutNav />
          </LaunchTransition>
        </ErrorBoundary>
      </ActiveWorkoutProvider>
    </ThemeProvider>
  );
}

function RootLayoutNav() {
  const colorScheme = useColorScheme();

  return (
    <NavigationThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      <Stack>
        <Stack.Screen name="index" options={{ headerShown: false, animation: 'none' }} />
        <Stack.Screen name="(tabs)" options={{ headerShown: false, animation: 'none' }} />
        <Stack.Screen
          name="workout/[id]"
          options={{
            presentation: 'modal',
            headerShown: false,
          }}
        />
        <Stack.Screen
          name="settings"
          options={{
            presentation: 'modal',
            headerShown: false,
          }}
        />
        <Stack.Screen
          name="changelog"
          options={{
            presentation: 'modal',
            headerShown: false,
          }}
        />
        <Stack.Screen
          name="error-log"
          options={{
            presentation: 'modal',
            headerShown: false,
          }}
        />
        <Stack.Screen
          name="workout/create-split"
          options={{
            presentation: 'modal',
            headerShown: false,
          }}
        />
        <Stack.Screen
          name="workout/edit-session"
          options={{
            presentation: 'modal',
            headerShown: false,
          }}
        />
        {/* Drilled into from Insights: a push with the native header (title set by the screen) */}
        <Stack.Screen name="exercise/[id]" options={{ headerShown: true }} />
        <Stack.Screen
          name="workout/edit-split"
          options={{
            presentation: 'modal',
            headerShown: false,
          }}
        />
        <Stack.Screen
          name="workout/edit-template"
          options={{
            presentation: 'modal',
            headerShown: false,
          }}
        />
      </Stack>
    </NavigationThemeProvider>
  );
}
