import { Pressable, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Text, useColors } from '@/components/Themed';
import { Typography } from '@/constants/Typography';
import { Spacing } from '@/constants/Spacing';
import { haptics } from '@/utils/haptics';

/** The Workout tab's quiet second action, below the split: a session outside your split. */
export function EmptyWorkoutRow() {
  const colors = useColors();
  const router = useRouter();

  return (
    <Pressable
      onPress={() => {
        haptics.tap();
        router.push('/workout/empty');
      }}
      style={({ pressed }) => [styles.row, { backgroundColor: pressed ? colors.fillPrimary : 'transparent' }]}
      accessibilityRole="button"
      accessibilityLabel="Start an Empty Workout"
      accessibilityHint="Starts a workout outside your split"
      testID="empty-workout-row"
    >
      <Ionicons name="add-circle-outline" size={22} color={colors.tint} />

      <Text style={[styles.label, { color: colors.textSecondary }]}>Empty Workout</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    justifyContent: 'center',
    minHeight: 44,
    paddingLeft: Spacing.xs,
    paddingRight: Spacing.xs,
  },
  label: { ...Typography.subhead, fontWeight: '600' },
});
