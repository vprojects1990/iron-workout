import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useColors } from '@/components/Themed';
import { Button } from '@/components/ui/Button';
import { Typography } from '@/constants/Typography';
import { Spacing } from '@/constants/Spacing';

/** No meals on the selected day. Offers logging one when that day can take meals. */
export function NutritionEmptyState({ onAdd }: { onAdd?: () => void }) {
  const colors = useColors();

  return (
    <View style={styles.container}>
      <Ionicons name="restaurant-outline" size={32} color={colors.systemGray} />
      <Text style={[styles.title, { color: colors.text }]}>No meals logged</Text>
      {onAdd ? (
        <Button title="Log a Meal" variant="primary" fullWidth onPress={onAdd} style={styles.action} />
      ) : (
        <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
          You can log meals for today and earlier days.
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.md,
    gap: Spacing.sm,
  },
  title: {
    ...Typography.title3,
    marginTop: Spacing.xs,
  },
  subtitle: {
    ...Typography.subhead,
    textAlign: 'center',
  },
  action: {
    marginTop: Spacing.sm,
  },
});
