import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, StyleSheet } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import * as SplashScreen from 'expo-splash-screen';
import { usePathname } from 'expo-router';
import { useTheme } from '@/contexts/ThemeContext';
import Colors from '@/constants/Colors';

// After database startup, a slow screen must still be able to show its own loading or error UI.
const MAX_WAIT_MS = 1600;
const HomeReady = createContext<(() => void) | null>(null);

export function useLaunchReady(ready: boolean) {
  const notify = useContext(HomeReady);
  useEffect(() => {
    if (ready) notify?.();
  }, [ready, notify]);
}

/** Mounted once above navigation. No entrance animation on focus, resume or subsequent visits. */
export function LaunchTransition({ children, skip }: { children: ReactNode; skip: boolean }) {
  const path = usePathname();
  const { colorScheme, isLoading } = useTheme();
  const reduced = useReducedMotion();
  const [homeReady, setHomeReady] = useState(false);
  const notifyReady = useCallback(() => setHomeReady(true), []);
  const [logoReady, setLogoReady] = useState(false);
  const [finished, setFinished] = useState(skip);
  const [bypass, setBypass] = useState(false);
  const progress = useRef(new Animated.Value(0)).current;
  const onHome = path === '/workout';
  const directLink = path !== '/' && !onHome;
  const animate = !reduced && !directLink && !bypass;
  const ready = bypass || (!isLoading && (directLink || (onHome && homeReady && (logoReady || reduced))));

  useEffect(() => {
    if (finished || ready) return;
    const timer = setTimeout(() => setBypass(true), MAX_WAIT_MS);
    return () => clearTimeout(timer);
  }, [finished, ready]);

  useEffect(() => {
    if (finished || !ready) return;
    // Let the populated screen and matching logo paint behind the native launch view.
    let animation: Animated.CompositeAnimation | undefined;
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        SplashScreen.hide();
        if (!animate) {
          setFinished(true);
          return;
        }
        animation = Animated.timing(progress, {
          toValue: 1, duration: 400, easing: Easing.linear, useNativeDriver: true,
        });
        animation.start(({ finished: completed }) => {
          if (completed) setFinished(true);
        });
      });
    });
    return () => {
      cancelAnimationFrame(frame);
      animation?.stop();
    };
  }, [animate, finished, progress, ready]);

  const covered = !finished && animate;
  const lift = progress.interpolate({ inputRange: [0, 0.2, 0.6, 1], outputRange: [8, 8, 2, 0] });
  return (
    <HomeReady.Provider value={finished ? null : notifyReady}>
      <Animated.View
        style={[styles.screen, { backgroundColor: Colors[colorScheme].background },
          covered && { transform: [{ translateY: lift }] }]}
      >
        {children}
      </Animated.View>
      {covered && (
        <Animated.View
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={[styles.cover, {
            opacity: progress.interpolate({ inputRange: [0, 0.2, 1], outputRange: [1, 1, 0] }),
          }]}
        >
          <Animated.Image
            source={require('../../assets/images/splash-icon.png')}
            testID="launch-logo"
            resizeMode="contain"
            fadeDuration={0}
            onLoad={() => setLogoReady(true)}
            onError={() => setBypass(true)}
            style={[StyleSheet.absoluteFill, {
              width: '100%', height: '100%',
              opacity: progress.interpolate({ inputRange: [0, 0.625, 1], outputRange: [1, 0, 0] }),
              transform: [{ scale: progress.interpolate({ inputRange: [0, 0.625, 1], outputRange: [1, 0.92, 0.92] }) }],
            }]}
          />
        </Animated.View>
      )}
    </HomeReady.Provider>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  cover: { ...StyleSheet.absoluteFillObject, backgroundColor: '#1A1A2E' },
});
