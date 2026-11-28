import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  runOnJS,
} from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useColors } from '@/components/Themed';
import { Spacing, Radius } from '@/constants/Spacing';
import { Typography } from '@/constants/Typography';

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
}

export function SwipeableRow({ children, onDelete, deleteLabel = 'Delete', itemId }: SwipeableRowProps) {
  const colors = useColors();
  const translateX = useSharedValue(0);
  const startX = useSharedValue(0);
  const [isOpen, setIsOpen] = useState(false);

  // FlashList recycles rows: never carry an open Delete button over to another item.
  useEffect(() => {
    translateX.value = 0;
    setIsOpen(false);
  }, [itemId, translateX]);

  const setOpenJS = (open: boolean) => {
    setIsOpen(open);
    if (open) void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  };

  const close = () => {
    translateX.value = withSpring(0, SPRING);
    setIsOpen(false);
  };

  const handleDelete = () => {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    close();
    onDelete();
  };

  const panGesture = Gesture.Pan()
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
    <View style={styles.container}>
      {/* The Delete button stays in the accessibility tree, so VoiceOver users can reach it
          as a labelled button without needing the swipe gesture. */}
      <Animated.View style={[styles.actionContainer, actionStyle]}>
        <Pressable
          onPress={handleDelete}
          style={[styles.deleteButton, { backgroundColor: colors.error }]}
          accessibilityRole="button"
          accessibilityLabel={deleteLabel}
          testID="swipe-delete-button"
        >
          <Ionicons name="trash" size={22} color="#FFFFFF" />
          <Text style={styles.deleteText}>Delete</Text>
        </Pressable>
      </Animated.View>

      <GestureDetector gesture={panGesture}>
        <Animated.View style={[styles.rowContent, rowStyle]}>
          {children}
          {isOpen && (
            <Pressable
              style={StyleSheet.absoluteFill}
              onPress={close}
              accessibilityLabel="Close delete action"
            />
          )}
        </Animated.View>
      </GestureDetector>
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
    color: '#FFFFFF',
    fontWeight: '600',
    marginTop: Spacing.xs,
  },
  rowContent: {
    backgroundColor: 'transparent',
  },
});

export default SwipeableRow;
