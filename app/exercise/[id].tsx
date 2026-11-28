import { useMemo, useState } from 'react';
import { StyleSheet, ScrollView, View as RNView, ActivityIndicator } from 'react-native';
import { Stack, useLocalSearchParams } from 'expo-router';
import { Text, useColors } from '@/components/Themed';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { PRTag } from '@/components/ui/PRTag';
import { LineChart } from '@/components/charts/LineChart';
import { useExerciseHistory } from '@/hooks/useExerciseHistory';
import { useSettings, convertWeight, type WeightUnit } from '@/hooks/useSettings';
import { formatSets } from '@/utils/exerciseHistory';
import { roundHalf } from '@/utils/records';
import { Typography, TextStyles, FontFamilies } from '@/constants/Typography';
import { Spacing, Radius } from '@/constants/Spacing';

type Metric = 'e1rm' | 'heaviest';

const fmt = (n: number) => (Number.isInteger(n) ? `${n}` : n.toFixed(1));
const shortDate = (d: Date) => d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
const longDate = (d: Date) => d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });

/** One exercise's progress: chart (estimated 1RM or heaviest set), bests, and every session. */
export default function ExerciseHistoryScreen() {
  const params = useLocalSearchParams<{ id: string | string[] }>();
  const id = Array.isArray(params.id) ? params.id[0] : params.id;
  const colors = useColors();
  const { settings } = useSettings();
  const unit = settings.weightUnit as WeightUnit;
  const { exercise, sessions, loading, error } = useExerciseHistory(id);
  const [metric, setMetric] = useState<Metric>('e1rm');

  const toDisplay = (kg: number) => convertWeight(kg, unit);

  // Sessions that can be charted for the chosen metric (bodyweight-only sessions have no value)
  const points = useMemo(
    () =>
      sessions
        .map(s => ({ s, value: metric === 'e1rm' ? s.bestE1rm : s.heaviest > 0 ? s.heaviest : null }))
        .filter((p): p is { s: (typeof sessions)[number]; value: number } => p.value != null)
        .map(({ s, value }) => ({
          value: roundHalf(convertWeight(value, unit)),
          label: shortDate(s.completedAt),
          highlight: s.isPR,
        })),
    [sessions, metric, unit]
  );

  const bestE1rm = sessions.reduce((m, s) => Math.max(m, s.bestE1rm ?? 0), 0);
  const heaviest = sessions.reduce((m, s) => Math.max(m, s.heaviest), 0);
  const metricName = metric === 'e1rm' ? 'Estimated 1RM' : 'Heaviest set';
  const summary =
    points.length > 1
      ? `${metricName}, ${fmt(points[0].value)} to ${fmt(points[points.length - 1].value)} ${unit} over ${points.length} sessions, best ${fmt(
          Math.max(...points.map(p => p.value))
        )}`
      : metricName;

  return (
    <>
      <Stack.Screen
        options={{
          title: exercise?.name ?? 'Exercise',
          headerBackTitle: 'Insights',
          headerTintColor: colors.tint,
          headerTitleStyle: { fontFamily: FontFamilies.body.semibold, color: colors.text },
          headerStyle: { backgroundColor: colors.groupedBackground },
          headerShadowVisible: false,
        }}
      />
      <ScrollView
        style={{ backgroundColor: colors.groupedBackground }}
        contentContainerStyle={styles.content}
        contentInsetAdjustmentBehavior="automatic"
      >
        {loading ? (
          <ActivityIndicator style={styles.loading} color={colors.textSecondary} />
        ) : error ? (
          <Text style={[styles.message, { color: colors.textSecondary }]}>Couldn’t load this exercise’s history.</Text>
        ) : !exercise ? (
          <Text style={[styles.message, { color: colors.textSecondary }]}>This exercise doesn’t exist any more.</Text>
        ) : sessions.length === 0 ? (
          <RNView style={styles.empty}>
            <Text style={[styles.emptyTitle, { color: colors.text }]}>No sessions yet</Text>
            <Text style={[styles.message, { color: colors.textSecondary }]}>
              Finish a workout with this exercise to see its history here.
            </Text>
          </RNView>
        ) : (
          <>
            <SegmentedControl<Metric>
              options={[
                { label: 'Estimated 1RM', value: 'e1rm' },
                { label: 'Heaviest', value: 'heaviest' },
              ]}
              selectedValue={metric}
              onValueChange={setMetric}
            />

            <RNView style={[styles.card, { backgroundColor: colors.card, borderColor: colors.separator }]}>
              <Text style={[styles.unit, { color: colors.textSecondary }]}>{unit}</Text>
              {points.length > 1 ? (
                <LineChart points={points} formatValue={fmt} accessibilityLabel={summary} />
              ) : (
                <Text style={[styles.message, { color: colors.textSecondary }]}>
                  {points.length === 1
                    ? 'Log another session to see a trend.'
                    : metric === 'e1rm'
                      ? 'No sets of 12 reps or fewer with weight yet.'
                      : 'No weighted sets yet.'}
                </Text>
              )}
              {points.some(p => p.highlight) ? (
                <RNView style={styles.legend}>
                  <RNView style={[styles.legendDot, { backgroundColor: colors.prBadge }]} />
                  <Text style={[styles.legendText, { color: colors.textSecondary }]}>Personal record</Text>
                </RNView>
              ) : null}
            </RNView>

            <RNView style={[styles.group, { backgroundColor: colors.card, borderColor: colors.separator }]}>
              {[
                { label: 'Best estimated 1RM', value: bestE1rm > 0 ? `${fmt(roundHalf(toDisplay(bestE1rm)))} ${unit}` : 'None' },
                { label: 'Heaviest set', value: heaviest > 0 ? `${fmt(toDisplay(heaviest))} ${unit}` : 'None' },
                { label: 'Sessions', value: `${sessions.length}` },
              ].map((row, i) => (
                <RNView key={row.label}>
                  {i > 0 ? <RNView style={[styles.separator, { backgroundColor: colors.separator }]} /> : null}
                  <RNView style={styles.statRow} accessible accessibilityLabel={`${row.label}, ${row.value}`}>
                    <Text style={[styles.statLabel, { color: colors.text }]}>{row.label}</Text>
                    <Text style={[styles.statValue, { color: colors.text }]}>{row.value}</Text>
                  </RNView>
                </RNView>
              ))}
            </RNView>

            <Text style={[styles.sectionTitle, { color: colors.textSecondary }]} accessibilityRole="header">
              Sessions
            </Text>
            <RNView style={[styles.group, { backgroundColor: colors.card, borderColor: colors.separator }]}>
              {[...sessions].reverse().map((s, i) => (
                <RNView key={s.sessionId}>
                  {i > 0 ? <RNView style={[styles.separator, { backgroundColor: colors.separator }]} /> : null}
                  <RNView style={styles.sessionRow}>
                    <RNView style={styles.sessionTop}>
                      <Text style={[styles.sessionDate, { color: colors.text }]}>{longDate(s.completedAt)}</Text>
                      {s.isPR ? <PRTag /> : null}
                    </RNView>
                    <Text style={[styles.sessionMeta, { color: colors.textSecondary }]}>{s.templateName}</Text>
                    <Text style={[styles.sets, { color: colors.text }]}>{formatSets(s.sets, toDisplay)}</Text>
                  </RNView>
                </RNView>
              ))}
            </RNView>
          </>
        )}
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: Spacing.lg,
    paddingBottom: Spacing.section,
    gap: Spacing.lg,
  },
  loading: {
    marginTop: Spacing.section,
  },
  empty: {
    alignItems: 'center',
    paddingVertical: Spacing.section,
    gap: Spacing.sm,
  },
  emptyTitle: {
    ...Typography.headline,
  },
  message: {
    ...Typography.subhead,
    textAlign: 'center',
    paddingVertical: Spacing.lg,
  },
  card: {
    borderRadius: Radius.large,
    borderWidth: StyleSheet.hairlineWidth,
    padding: Spacing.lg,
    gap: Spacing.sm,
  },
  unit: {
    ...Typography.caption1,
  },
  legend: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    marginTop: Spacing.xs,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  legendText: {
    ...Typography.caption1,
  },
  group: {
    borderRadius: Radius.large,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  separator: {
    height: StyleSheet.hairlineWidth,
    marginLeft: Spacing.lg,
  },
  statRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    minHeight: 44,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
  },
  statLabel: {
    ...Typography.body,
  },
  statValue: {
    ...Typography.body,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  sectionTitle: {
    ...TextStyles.statLabel,
    marginBottom: -Spacing.sm,
    marginLeft: Spacing.xs,
  },
  sessionRow: {
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    gap: 2,
  },
  sessionTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  sessionDate: {
    ...Typography.body,
    fontWeight: '600',
  },
  sessionMeta: {
    ...Typography.footnote,
  },
  sets: {
    ...TextStyles.numericSmall,
    marginTop: Spacing.xs,
    lineHeight: 22,
  },
});
