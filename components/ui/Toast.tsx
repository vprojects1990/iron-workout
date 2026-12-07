import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, FadeOut, useReducedMotion } from 'react-native-reanimated';
import { useColors } from '@/components/Themed';
import { Typography } from '@/constants/Typography';
import { Spacing, Radius, Layout } from '@/constants/Spacing';

/** How long a toast stays up, and how long when VoiceOver is on (time to reach the action). */
export const TOAST_MS = 5000;
export const TOAST_SCREEN_READER_MS = 10000;
/** The bar's height plus its gap: what a screen leaves free at the bottom while a toast is up. */
export const TOAST_SPACE = 48 + Spacing.md;

export type ToastData = {
  /** New for every toast, so a second one restarts the timer. */
  id: number;
  message: string;
  action?: { label: string; onPress: () => void };
};

/** Holds the one toast a screen shows. A new toast replaces the current one. */
export function useToast() {
  const [toast, setToast] = useState<ToastData | null>(null);
  const nextId = useRef(1);
  const show = useCallback((message: string, action?: ToastData['action']) => {
    setToast({ id: nextId.current++, message, action });
  }, []);
  const hide = useCallback((id?: number) => {
    // A stale timer must not hide the toast that replaced its own
    setToast(t => (id === undefined || t?.id === id ? null : t));
  }, []);
  return { toast, show, hide };
}

interface ToastProps {
  toast: ToastData | null;
  onHide: (id: number) => void;
  /** Distance from the bottom of the screen (add the safe-area inset). */
  bottom: number;
}

/**
 * A one-line message at the bottom of the screen, with an optional action such as Undo. It
 * fades in and out (no slide: the Motion Budget Rule), or just appears with Reduce Motion, and
 * hides itself after a few seconds. VoiceOver reads it out when it appears.
 */
export function Toast({ toast, onHide, bottom }: ToastProps) {
  const colors = useColors();
  const reduceMotion = useReducedMotion();
  // The action runs once, even if it's tapped twice before the toast goes
  const actedRef = useRef<number | null>(null);

  useEffect(() => {
    if (!toast) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let cancelled = false;
    AccessibilityInfo.announceForAccessibility(
      toast.action ? `${toast.message}. ${toast.action.label} is available.` : toast.message
    );
    void AccessibilityInfo.isScreenReaderEnabled()
      .catch(() => false)
      .then(on => {
        if (!cancelled) timer = setTimeout(() => onHide(toast.id), on ? TOAST_SCREEN_READER_MS : TOAST_MS);
      });
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [toast, onHide]);

  // The wrapper stays mounted so the bar's fade-out can play when it's hidden
  return (
    <View pointerEvents="box-none" style={[styles.wrap, { bottom }]}>
      {toast ? (
        <Animated.View
          key={toast.id}
          entering={reduceMotion ? undefined : FadeIn.duration(180)}
          exiting={reduceMotion ? undefined : FadeOut.duration(150)}
          style={[styles.bar, { backgroundColor: colors.toastBackground, borderColor: colors.toastBorder }]}
          testID="toast"
        >
          <Text style={[styles.message, { color: colors.toastText }]} numberOfLines={2} maxFontSizeMultiplier={Layout.maxLabelFontScale}>
            {toast.message}
          </Text>
          {toast.action ? (
            <Pressable
              onPress={() => {
                if (actedRef.current === toast.id) return;
                actedRef.current = toast.id;
                onHide(toast.id);
                toast.action?.onPress();
              }}
              hitSlop={8}
              style={({ pressed }) => [styles.action, pressed && { opacity: 0.6 }]}
              accessibilityRole="button"
              accessibilityLabel={`${toast.action.label}, ${toast.message}`}
            >
              <Text style={[styles.actionText, { color: colors.toastAction }]} maxFontSizeMultiplier={Layout.maxLabelFontScale}>
                {toast.action.label}
              </Text>
            </Pressable>
          ) : null}
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    left: Spacing.lg,
    right: Spacing.lg,
  },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 48,
    paddingLeft: Spacing.lg,
    paddingRight: Spacing.xs,
    borderRadius: Radius.large,
    borderWidth: StyleSheet.hairlineWidth,
  },
  message: {
    ...Typography.subhead,
    flex: 1,
    paddingVertical: Spacing.md,
  },
  action: {
    minHeight: 44,
    minWidth: 44,
    paddingHorizontal: Spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionText: {
    ...Typography.headline,
  },
});
