import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Text, useColors } from '@/components/Themed';
import { TextStyles } from '@/constants/Typography';
import { Spacing, Radius } from '@/constants/Spacing';

/** The small "PR" tag: tinted effort fill with text-safe effort text. `count` shows "2 PRs". */
export function PRTag({ count }: { count?: number } = {}) {
  const colors = useColors();
  if (count !== undefined && count <= 0) return null;
  const label = count === undefined ? 'PR' : `${count} ${count === 1 ? 'PR' : 'PRs'}`;
  const spoken =
    count === undefined ? 'Personal record' : `${count} personal ${count === 1 ? 'record' : 'records'}`;
  return (
    <View style={[styles.tag, { backgroundColor: colors.accent + '1F' }]} accessibilityLabel={spoken}>
      <Text style={[styles.text, { color: colors.accentText }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  tag: { borderRadius: Radius.xs, paddingHorizontal: Spacing.xs, paddingVertical: 1 },
  text: { ...TextStyles.badge },
});

export default PRTag;
