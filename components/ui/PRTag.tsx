import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Text, useColors } from '@/components/Themed';
import { TextStyles } from '@/constants/Typography';
import { Spacing, Radius } from '@/constants/Spacing';

/** The small "PR" tag: tinted effort fill with text-safe effort text. */
export function PRTag() {
  const colors = useColors();
  return (
    <View style={[styles.tag, { backgroundColor: colors.accent + '1F' }]} accessibilityLabel="Personal record">
      <Text style={[styles.text, { color: colors.accentText }]}>PR</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  tag: { borderRadius: Radius.xs, paddingHorizontal: Spacing.xs, paddingVertical: 1 },
  text: { ...TextStyles.badge },
});

export default PRTag;
