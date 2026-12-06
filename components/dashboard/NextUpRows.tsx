import { Pressable, StyleSheet, View as RNView } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Text, useColors } from '@/components/Themed';
import { Typography } from '@/constants/Typography';
import { Spacing, Layout } from '@/constants/Spacing';
import { haptics } from '@/utils/haptics';
import type { NextUpRow } from '@/utils/nextUpProgress';

/**
 * How each lift in the next session is moving, so you know what to push before you start.
 * Stalled and ready-to-add-weight lifts come first. Tapping a lift opens its history.
 * Shown inside the Workout tab's hero card (TodayCard), under "Lifts to push".
 */
export function NextUpRows({ rows }: { rows: readonly NextUpRow[] }) {
  const colors = useColors();
  const router = useRouter();
  const toneColor = (tone: NextUpRow['tone']) =>
    // The same colours as Insights' ExerciseRow
    tone === 'progress' ? colors.successText : tone === 'attention' ? colors.warningText : colors.textSecondary;

  return (
    <>
      {rows.map((row, i) => (
        <Pressable
          key={row.exerciseId}
          onPress={() => {
            haptics.tap();
            router.push({ pathname: '/exercise/[id]', params: { id: row.exerciseId } });
          }}
          style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.fillPrimary }]}
          accessibilityRole="button"
          accessibilityLabel={`${row.name}, ${row.label}. ${row.spoken}`}
          accessibilityHint="Shows every session of this lift"
        >
          <RNView style={styles.rowText}>
            <Text style={[styles.name, { color: colors.text }]} numberOfLines={1}>
              {row.name}
            </Text>
            <Text style={[styles.detail, { color: colors.textSecondary }]} numberOfLines={1}>
              {row.detail}
            </Text>
          </RNView>
          <Text maxFontSizeMultiplier={Layout.maxLabelFontScale} style={[styles.label, { color: toneColor(row.tone) }]}>
            {row.label}
          </Text>
          <Ionicons name="chevron-forward" size={18} color={colors.textTertiary} />
          {i < rows.length - 1 && <RNView style={[styles.separator, { backgroundColor: colors.separator }]} />}
        </Pressable>
      ))}
    </>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    minHeight: 60,
    paddingLeft: Spacing.lg,
    paddingRight: Spacing.md,
    paddingVertical: Spacing.sm,
  },
  rowText: { flex: 1 },
  name: { ...Typography.body, fontWeight: '600' },
  detail: { ...Typography.footnote, marginTop: 2, fontVariant: ['tabular-nums'] },
  label: { ...Typography.subhead, fontWeight: '600' },
  separator: {
    position: 'absolute',
    left: Spacing.lg,
    right: 0,
    bottom: 0,
    height: StyleSheet.hairlineWidth,
  },
});
