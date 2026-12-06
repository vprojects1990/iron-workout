import { Pressable, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Text, useColors } from '@/components/Themed';
import { Typography } from '@/constants/Typography';
import { Spacing, Radius } from '@/constants/Spacing';
import { haptics } from '@/utils/haptics';

/** The Workout tab's quiet second action, under the hero: a session outside your split. */
export function EmptyWorkoutRow() {
  const colors = useColors();
  const router = useRouter();

  return (
    <Pressable
      onPress={() => {
        haptics.tap();
        router.push('/workout/empty');
      }}
      style={({ pressed }) => [
        styles.row,
        { backgroundColor: pressed ? colors.fillPrimary : colors.card, borderColor: colors.separator },
      ]}
      accessibilityRole="button"
      accessibilityLabel="Start an empty workout"
      accessibilityHint="Starts a workout outside your split"
      testID="empty-workout-row"
    >
      <Ionicons name="add-circle-outline" size={22} color={colors.tint} />
      <View style={styles.text}>
        <Text style={[styles.label, { color: colors.text }]} numberOfLines={1}>
          Start an empty workout
        </Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={colors.textTertiary} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    minHeight: 56,
    paddingLeft: Spacing.lg,
    paddingRight: Spacing.md,
    borderRadius: Radius.large,
    borderWidth: StyleSheet.hairlineWidth,
  },
  text: { flex: 1 },
  label: { ...Typography.body, fontWeight: '600' },
});
