import { Pressable, StyleSheet, View as RNView } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Text, useColors } from '@/components/Themed';
import { Typography } from '@/constants/Typography';
import { Spacing, Radius, Layout } from '@/constants/Spacing';
import { haptics } from '@/utils/haptics';
import type { NextUpRow } from '@/utils/nextUpProgress';

/**
 * Workout tab: how each lift in the next session is moving, so you know what to push before you
 * start. Stalled and ready-to-add-weight lifts come first. Tapping a lift opens its history.
 */
export function NextUpSection({
  name,
  when,
  rows,
  onSeeInsights,
}: {
  /** The workout's name without its weekday, e.g. "Upper B". */
  name: string;
  /** "Today", "Tomorrow", "Thursday"… */
  when: string;
  rows: readonly NextUpRow[];
  onSeeInsights: () => void;
}) {
  const colors = useColors();
  const router = useRouter();
  const toneColor = (tone: NextUpRow['tone']) =>
    // The same colours as Insights' ExerciseRow
    tone === 'progress' ? colors.successText : tone === 'attention' ? colors.warningText : colors.textSecondary;

  return (
    <RNView style={styles.section}>
      <RNView style={styles.header}>
        <RNView style={styles.headerText}>
          <Text
            style={[styles.title, { color: colors.text }]}
            numberOfLines={1}
            accessibilityRole="header"
            accessibilityLabel={`Next up: ${name}, ${when}`}
          >
            Next up: {name}
          </Text>
          <Text style={[styles.when, { color: colors.textSecondary }]}>{when}</Text>
        </RNView>
        <Pressable
          onPress={() => {
            haptics.tap();
            onSeeInsights();
          }}
          style={({ pressed }) => [styles.link, pressed && { backgroundColor: colors.fillPrimary }]}
          accessibilityRole="button"
          accessibilityLabel="See Insights"
        >
          <Text maxFontSizeMultiplier={Layout.maxLabelFontScale} style={[styles.linkText, { color: colors.tint }]}>
            See Insights
          </Text>
        </Pressable>
      </RNView>

      <RNView style={[styles.group, { backgroundColor: colors.card, borderColor: colors.separator }]}>
        {rows.length === 0 ? (
          <Text style={[styles.empty, { color: colors.textSecondary }]}>
            Log {name} twice to see how each lift is moving.
          </Text>
        ) : (
          rows.map((row, i) => (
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
              <Text
                maxFontSizeMultiplier={Layout.maxLabelFontScale}
                style={[styles.label, { color: toneColor(row.tone) }]}
              >
                {row.label}
              </Text>
              <Ionicons name="chevron-forward" size={18} color={colors.textTertiary} />
              {i < rows.length - 1 && <RNView style={[styles.separator, { backgroundColor: colors.separator }]} />}
            </Pressable>
          ))
        )}
      </RNView>
    </RNView>
  );
}

const styles = StyleSheet.create({
  section: { gap: Spacing.sm },
  header: { flexDirection: 'row', alignItems: 'center', paddingLeft: Spacing.xs },
  headerText: { flex: 1 },
  title: { ...Typography.headline },
  when: { ...Typography.footnote, marginTop: 2 },
  link: {
    minHeight: 44,
    paddingHorizontal: Spacing.md,
    justifyContent: 'center',
    borderRadius: Radius.medium,
  },
  linkText: { ...Typography.subhead, fontWeight: '600' },
  group: {
    borderRadius: Radius.large,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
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
  empty: { ...Typography.subhead, padding: Spacing.lg },
});
