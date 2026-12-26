import React, { useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, Pressable, StyleProp, ViewStyle } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  runOnJS,
} from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from '@/utils/feedback';
import { useColors } from '@/components/Themed';
import { Spacing, Radius } from '@/constants/Spacing';
import { Typography } from '@/constants/Typography';
import Colors from '@/constants/Colors';

// Swiping reveals a Delete button; nothing is removed until it is tapped.
const ACTION_WIDTH = 88;
const OPEN_THRESHOLD = ACTION_WIDTH / 2;
const SPRING = { damping: 20, stiffness: 300 };

interface SwipeableRowProps {
  children: React.ReactNode;
  onDelete: () => void;
  /** Label read by VoiceOver for the delete button. */
  deleteLabel?: string;
  /** Identity of the row's item; recycled list rows reset to closed when it changes. */
  itemId?: string;
  /** Overrides for the outer container (e.g. flat rows inside a grouped list). */
  style?: StyleProp<ViewStyle>;
  /** 'flat' squares off the Delete button for rows inside a grouped list. */
  variant?: 'card' | 'flat';
  /** When false the row can't be swiped and has no Delete button (default true). */
  enabled?: boolean;
}

export function SwipeableRow({
  children,
  onDelete,
  deleteLabel = 'Delete',
  itemId,
  style,
  variant = 'card',
  enabled = true,
}: SwipeableRowProps) {
  const colors = useColors();
  const translateX = useSharedValue(0);
  const startX = useSharedValue(0);
  const [isOpen, setIsOpen] = useState(false);
  const lastDeleteAt = useRef(0);

  // FlashList recycles rows: never carry an open Delete button over to another item.
  useEffect(() => {
    translateX.value = 0;
    setIsOpen(false);
  }, [itemId, translateX]);

  // Becoming un-swipeable (e.g. the last set left) closes any open Delete button
  useEffect(() => {
    if (!enabled) {
      translateX.value = 0;
      setIsOpen(false);
    }
  }, [enabled, translateX]);

  const setOpenJS = (open: boolean) => {
    setIsOpen(open);
    if (open) void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  };

  const close = () => {
    translateX.value = withSpring(0, SPRING);
    setIsOpen(false);
  };

  const handleDelete = () => {
    // Ignore a quick second tap while the row closes, so one item isn't deleted twice.
    // (Not tied to isOpen: VoiceOver presses Delete without swiping first.)
    const now = Date.now();
    if (now - lastDeleteAt.current < 600) return;
    lastDeleteAt.current = now;
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    close();
    onDelete();
  };

  const panGesture = Gesture.Pan()
    .enabled(enabled)
    .activeOffsetX([-10, 10])
    .failOffsetY([-5, 5])
    .onStart(() => {
      startX.value = translateX.value;
    })
    .onUpdate((event) => {
      const next = startX.value + event.translationX;
      // Only reveal to the left; resist past the action width.
      translateX.value = next > 0 ? 0 : next < -ACTION_WIDTH ? -ACTION_WIDTH + (next + ACTION_WIDTH) * 0.2 : next;
    })
    .onEnd(() => {
      const open = translateX.value < -OPEN_THRESHOLD;
      translateX.value = withSpring(open ? -ACTION_WIDTH : 0, SPRING);
      runOnJS(setOpenJS)(open);
    });

  const rowStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.value }],
  }));

  const actionStyle = useAnimatedStyle(() => ({
    opacity: translateX.value < -8 ? 1 : 0,
  }));

  return (
    <View style={[styles.container, style]}>
      <GestureDetector gesture={panGesture}>
        <Animated.View style={[styles.rowContent, rowStyle]}>
          {children}
          {isOpen && (
            <Pressable
              style={StyleSheet.absoluteFill}
              onPress={close}
              accessibilityRole="button"
              accessibilityLabel="Close delete action"
            />
          )}
        </Animated.View>
      </GestureDetector>
      {/* Rendered after the row so VoiceOver reads the row first, then its Delete button;
          zIndex keeps it visually behind the row until a swipe reveals it. */}
      {enabled && (
      <Animated.View style={[styles.actionContainer, actionStyle]}>
        <Pressable
          onPress={handleDelete}
          style={({ pressed }) => [styles.deleteButton, { backgroundColor: colors.buttonDestructive }, variant === 'flat' && styles.flatButton, pressed && { opacity: 0.7 }]}
          accessibilityRole="button"
          accessibilityLabel={deleteLabel}
          testID="swipe-delete-button"
        >
          <Ionicons name="trash" size={22} color={colors.textOnFill} />
          <Text style={styles.deleteText}>Delete</Text>
        </Pressable>
      </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'relative',
    overflow: 'hidden',
    borderRadius: Radius.large,
    marginBottom: Spacing.md,
  },
  actionContainer: {
    zIndex: 0,
    position: 'absolute',
    right: 0,
    top: 0,
    bottom: 0,
    width: ACTION_WIDTH,
  },
  deleteButton: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.large,
  },
  deleteText: {
    ...Typography.caption1,
    color: Colors.light.textOnFill, // white on a fill, the same in both modes
    fontWeight: '600',
    marginTop: Spacing.xs,
  },
  rowContent: {
    zIndex: 1,
    backgroundColor: 'transparent',
  },
  flatButton: {
    borderRadius: 0,
  },
});

export default SwipeableRow;
