import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Text, useColors } from '@/components/Themed';
import { Typography } from '@/constants/Typography';
import { Spacing, Radius } from '@/constants/Spacing';

interface InlineHintProps {
  text: string;
  onDismiss: () => void;
}

/** A quiet, one-time tip inside the card it's about. The close button hides it for good. */
export function InlineHint({ text, onDismiss }: InlineHintProps) {
  const colors = useColors();
  return (
    <View style={[styles.wrap, { backgroundColor: colors.fillQuaternary }]} testID="inline-hint">
      <Ionicons name="information-circle-outline" size={16} color={colors.textSecondary} />
      <Text style={[styles.text, { color: colors.textSecondary }]}>{text}</Text>
      <Pressable
        onPress={onDismiss}
        hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
        style={({ pressed }) => [styles.close, pressed && { opacity: 0.5 }]}
        accessibilityRole="button"
        accessibilityLabel="Dismiss tip"
        testID="inline-hint-dismiss"
      >
        <Ionicons name="close" size={16} color={colors.textSecondary} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    paddingVertical: Spacing.xs,
    paddingHorizontal: Spacing.sm,
    borderRadius: Radius.small,
    marginTop: Spacing.xs,
    // Room for the close button's tap area above the footer's Remove Set button
    marginBottom: Spacing.sm,
  },
  text: {
    ...Typography.footnote,
    flex: 1,
  },
  close: {
    width: 20,
    height: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

export default InlineHint;
