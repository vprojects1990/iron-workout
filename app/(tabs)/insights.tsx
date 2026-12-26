import {Strength} from "@/components/insights/Strength";
import { useState, useCallback, useMemo, useRef } from 'react';
import { StyleSheet, ScrollView, Pressable, Modal, Platform, useWindowDimensions, View as RNView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text, View, useColors } from '@/components/Themed';
import { useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useProgressiveOverload } from '@/hooks/useProgressiveOverload';
import { useSettings, convertWeight, type WeightUnit } from '@/hooks/useSettings';
import { useInsights } from '@/hooks/useInsights';
import { describeProgress } from '@/components/insights/describeProgress';
import { ExerciseRow } from '@/components/insights/ExerciseRow';
import { Button, SegmentedControl, SheetHeader, Skeleton, Bone, CardBones } from '@/components/ui';
import { Chip } from '@/components/ui/Chip';
import {
  ChartCard,
  DayBarChart,
  PairedDayBarChart,
  ProgressRow,
  WeeklyBarChart,
} from '@/components/charts/InsightCharts';
import {
  consistency,
  formatRest,
  formatTonnage,
  splitDayOptions,
  inRange,
  MAX_WORKOUT_SECONDS,
  plannedPerWeek,
  progressionByBodyPart,
  rangeStart,
  rest,
  spokenRest,
  volume,
  workoutTime,
  type BodyPartProgress,
  type InsightRange,
  type Verdict,
} from '@/utils/insights';
import { Typography, TextStyles } from '@/constants/Typography';
import { Spacing, Radius } from '@/constants/Spacing';
import { haptics } from '@/utils/haptics';

type Metric = 'time' | 'volume' | 'rest';
const METRICS: { label: string; value: Metric }[] = [
  { label: 'Time', value: 'time' },
  { label: 'Volume', value: 'volume' },
  { label: 'Rest', value: 'rest' },
];

const RANGES: { label: string; value: InsightRange }[] = [
  { label: '4 weeks', value: '4w' },
  { label: '12 weeks', value: '12w' },
  { label: 'All', value: 'all' },
];

/** Latest recommendations: this many, then "Show all". */
const ATTENTION_PREVIEW = 5;

const VERDICT_LABEL: Record<Verdict, string> = { progressed: 'Progressing', held: 'Holding', stalled: 'Stalled' };

function plural(n: number, word: string): string {
  return `${n} ${n === 1 ? word : `${word}s`}`;
}

function shortDate(d: Date): string {
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

export default function InsightsScreen() {
  const { settings, refetch: refetchSettings } = useSettings();
  const unit: WeightUnit = settings.weightUnit === 'lbs' ? 'lbs' : 'kg';
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();

  const { width, fontScale } = useWindowDimensions();
  const stacked = width < 360 || fontScale > 1.2;
  const [metric, setMetric] = useState<Metric>('time');
  const [range, setRange] = useState<InsightRange>('12w');
  const [dayFilter, setDayFilter] = useState<string | null>(null);
  const changeRange = (value: InsightRange) => {
    setRange(value);
    setDayFilter(null);
  };
  const [openPart, setOpenPart] = useState<BodyPartProgress | null>(null);
  // A lift picked in the body-part sheet opens once the sheet has finished closing: pushing a
  // screen while an iOS page sheet is still dismissing leaves its header back button dead
  const pendingLift = useRef<string | null>(null);
  const openPendingLift = () => {
    const id = pendingLift.current;
    pendingLift.current = null;
    if (id) router.push({ pathname: '/exercise/[id]', params: { id } });
  };
  const [showAllAttention, setShowAllAttention] = useState(false);

  const { data, loading, error, refetch } = useInsights();
  const { exerciseProgress, refetch: refetchProgress } = useProgressiveOverload();
  const hasLoadedRef = useRef(false);
  if (!loading) hasLoadedRef.current = true;

  useFocusEffect(
    useCallback(() => {
      void refetch();
      void refetchProgress();
      void refetchSettings();
    }, [refetch, refetchProgress, refetchSettings])
  );

  // Every chart follows the range; the maths is in utils/insights.ts
  const insights = useMemo(() => {
    const now = new Date();
    const start = rangeStart(range, now, data.sessions);
    const sessions = inRange(data.sessions, start, now);
    const ids = new Set(sessions.map(s => s.id));
    const sets = data.sets.filter(s => ids.has(s.sessionId));
    return {
      start,
      now,
      sessions,
      workingSets: sets.length,
      time: workoutTime(sessions),
      volume: volume(sessions, sets),
      rest: rest(sessions, sets),
      // Every workout, so the streak isn't cut off by the range; the plan is the latest workout's split
      consistency: consistency(data.sessions, start, now, plannedPerWeek(data.templates, data.sessions[0]?.templateId ?? null)),
      // Your split's workouts only, in the same order as the bars
      dayOptions: splitDayOptions(sessions, data.templates),
    };
  }, [data, range]);

  const activeDay = dayFilter !== null && insights.dayOptions.some(o => o.key === dayFilter) ? dayFilter : null;
  const parts = useMemo(
    () =>
      progressionByBodyPart(data.sessions, data.sets, data.exercises, insights.start, activeDay, (exerciseId, templateId) =>
        templateId ? data.repMax.get(`${templateId}|${exerciseId}`) ?? null : null
      ),
    [data, insights.start, activeDay]
  );

  const attention = useMemo(
    () =>
      exerciseProgress
        .filter(p => p.currentWeight !== null && describeProgress(p, unit).needsAttention)
        .sort((a, b) => Number(b.readyToIncrease) - Number(a.readyToIncrease)),
    [exerciseProgress, unit]
  );
  const readyCount = attention.filter(p => p.readyToIncrease).length;
  const shownAttention = showAllAttention ? attention : attention.slice(0, ATTENTION_PREVIEW);

  // Lifts by their latest verdict, across every body part
  const liftTotals = parts.reduce(
    (t, p) => ({ progressed: t.progressed + p.progressed, held: t.held + p.held, stalled: t.stalled + p.stalled, total: t.total + p.total }),
    { progressed: 0, held: 0, stalled: 0, total: 0 }
  );

  const { time, volume: vol, rest: rst, consistency: cons } = insights;
  const weight = (kg: number) => String(convertWeight(kg, unit));

  const body = () => {
    if (!hasLoadedRef.current) {
      // Shaped like the charts and the lift list that follow
      return (
        <Skeleton>
          <Bone height={200} radius={Radius.large} />
          <Bone height={200} radius={Radius.large} />
          <CardBones header rows={3} />
        </Skeleton>
      );
    }
    if (error) {
      return (
        <RNView style={styles.empty}>
          <Text style={[styles.emptyTitle, { color: colors.text }]}>Couldn’t load insights</Text>
          <Button title="Try Again" variant="secondary" onPress={() => void refetch()} style={{ marginTop: Spacing.lg }} />
        </RNView>
      );
    }
    if (data.sessions.length === 0) {
      return (
        <RNView style={styles.empty}>
          <Ionicons name="analytics-outline" size={40} color={colors.textTertiary} />
          <Text style={[styles.emptyTitle, { color: colors.text }]}>Not enough data yet</Text>
          <Text style={[styles.emptyText, { color: colors.textSecondary }]}>
            Log a few workouts and your charts show up here.
          </Text>
          <Button
            title="Start a Workout"
            variant="secondary"
            onPress={() => router.navigate('/(tabs)/workout')}
            style={styles.emptyAction}
          />
        </RNView>
      );
    }

    if (!insights.sessions.length) {
      return (
        <RNView style={styles.empty}>
          <Text style={[styles.emptyTitle, { color: colors.text }]}>No workouts in this range</Text>
          <Button title="Show all history" variant="secondary" onPress={() => changeRange('all')} />
        </RNView>
      );
    }
    const summary = [
      { label: 'Workouts', value: String(insights.sessions.length) },
      { label: 'Working sets', value: String(insights.workingSets) },
      { label: 'Avg time', value: time.averageMinutes === null ? '—' : `${time.averageMinutes} min` },
    ];
    const thisWeek = cons.weeks[cons.weeks.length - 1]?.count ?? 0;
    const consCaption = [
      cons.perWeek === null ? 'first full week in progress' : null,
      cons.perWeek !== null ? `${thisWeek} this week` : null,
      cons.plan !== null && cons.streak > 0 ? `${cons.streak}-week streak` : null,
    ]
      .filter(Boolean)
      .join(' · ');
    const timedCount = time.byDay.reduce((n, d) => n + d.count, 0);
    const restCount = rst.byDay.reduce((n, d) => n + d.count, 0);
    const tonnage = vol.averageTonnageKg !== null ? formatTonnage(vol.averageTonnageKg, unit) : '';
    const volCaption = [vol.averageExercises !== null ? `${vol.averageExercises} exercises` : null, tonnage ? `${tonnage} avg` : null]
      .filter(Boolean)
      .join(' · ');

    return (
      <>
        <RNView style={[styles.summary, { backgroundColor: colors.card, borderColor: colors.separator }]}>
          <Text style={[styles.date, { color: colors.textSecondary }]}>
            {insights.start.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: insights.start.getFullYear() === insights.now.getFullYear() ? undefined : 'numeric' })}
            {' – '}{insights.now.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}
          </Text>
          <RNView style={stacked ? styles.summaryStack : styles.summaryRow}>
            {summary.map(item => (
              <RNView key={item.label} accessible accessibilityLabel={`${item.label}, ${item.value}`}
                style={stacked ? styles.statRow : styles.stat}>
                <Text style={[styles.statLabel, { color: colors.textSecondary }]}>{item.label}</Text>
                <Text style={[styles.statValue, { color: colors.text }]}>{item.value}</Text>
              </RNView>
            ))}
          </RNView>
        </RNView>

        <Strength data={data} unit={unit} />
        {/* Consistency */}
        <ChartCard
          label="Weekly workouts"
          value={cons.perWeek !== null ? `${cons.perWeek} avg` : `${thisWeek} this week`}
          caption={consCaption}
          footnote={cons.plan === null ? 'Give your split days a weekday to see a plan line.' : null}
          accessibilityLabel={`Consistency: ${
            cons.perWeek !== null ? `averaging ${cons.perWeek} workouts a week` : 'first full week in progress'
          }, ${thisWeek} this week${
            cons.plan !== null ? `, plan ${cons.plan}, streak ${cons.streak} ${cons.streak === 1 ? 'week' : 'weeks'}` : ''
          }`}
        >
          <WeeklyBarChart
            plan={cons.plan}
            weeks={cons.weeks.map((w, i) => ({
              value: w.count,
              label:
                i === cons.weeks.length - 1
                  ? 'This week'
                  : i === 0 && cons.weeks.length > 3 ? shortDate(w.start) : undefined,
              alignEnd: i === cons.weeks.length - 1 && cons.weeks.length > 1,
            }))}
          />
        </ChartCard>

        {/* Lift progress */}
        <RNView style={styles.section}>
          <RNView style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: colors.text }]} accessibilityRole="header">
              Lift progress
            </Text>
            {liftTotals.total > 0 && (
              <Text style={[styles.sectionCount, { color: colors.textSecondary }]}>{plural(liftTotals.total, 'lift')}</Text>
            )}
          </RNView>
          {insights.dayOptions.length >= 2 && (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chips}
              style={styles.chipScroll}
              accessibilityLabel="Filter by workout"
            >
              <Chip
                label="All"
                selected={activeDay === null}
                accessibilityHint="Shows every workout"
                onPress={() => {
                  haptics.selection();
                  setDayFilter(null);
                }}
              />
              {insights.dayOptions.map(o => (
                <Chip
                  key={o.key}
                  label={o.label}
                  selected={activeDay === o.key}
                  accessibilityHint={`Shows only ${o.label} workouts`}
                  onPress={() => {
                    haptics.selection();
                    setDayFilter(activeDay === o.key ? null : o.key);
                  }}
                />
              ))}
            </ScrollView>
          )}
          <RNView style={[styles.card, { backgroundColor: colors.card, borderColor: colors.separator }]}>
            {parts.length > 0 ? (
              <>
                <RNView style={[styles.legend, { borderBottomColor: colors.separator }]}>
                  {[
                    { label: 'progressing', count: liftTotals.progressed, color: colors.success },
                    { label: 'holding', count: liftTotals.held, color: colors.textTertiary },
                    { label: 'stalled', count: liftTotals.stalled, color: colors.warning },
                  ].map(item => (
                    <RNView style={styles.legendItem} key={item.label}>
                      <RNView style={[styles.dot, { backgroundColor: item.color }]} />
                      <Text style={[styles.statLabel, { color: colors.textSecondary }]}>{item.count} {item.label}</Text>
                    </RNView>
                  ))}
                </RNView>
                {parts.map(part => (
                  <ProgressRow
                    key={part.key}
                    label={part.label}
                    progressed={part.progressed}
                    held={part.held}
                    stalled={part.stalled}
                    onPress={() => {
                      haptics.tap();
                      pendingLift.current = null;
                      setOpenPart(part);
                    }}
                  />
                ))}
              </>
            ) : (
              <Text style={[styles.note, { color: colors.textSecondary }]}>
                Log a lift twice on the same workout day to compare sessions.
              </Text>
            )}
          </RNView>
        </RNView>

        {/* Latest recommendations */}
        {attention.length > 0 && (
          <RNView style={styles.section}>
            <Text style={[styles.sectionTitle, { color: colors.text }]} accessibilityRole="header">
              Latest recommendations
            </Text>
            <Text style={[styles.note, { color: colors.textSecondary }]}>Based on your latest sessions across all dates.</Text>
            {readyCount > 0 && (
              // From every workout, not the range: what to do next session
              <Text style={[styles.sectionNote, { color: colors.successText }]}>
                {readyCount} {readyCount === 1 ? 'lift' : 'lifts'} ready to add weight
              </Text>
            )}
            <RNView style={[styles.group, { backgroundColor: colors.card, borderColor: colors.separator }]}>
              {shownAttention.map((p, i) => (
                <ExerciseRow key={p.exerciseId} progress={p} unit={unit} isLast={i === shownAttention.length - 1} />
              ))}
            </RNView>
            {attention.length > ATTENTION_PREVIEW && (
              <Pressable
                onPress={() => setShowAllAttention(v => !v)}
                style={({ pressed }) => [styles.showAll, pressed && { backgroundColor: colors.fillPrimary }]}
                accessibilityRole="button"
                accessibilityState={{ expanded: showAllAttention }}
              >
                <Text style={[styles.showAllText, { color: colors.tint }]}>
                  {showAllAttention ? 'Show fewer' : `Show all ${attention.length}`}
                </Text>
              </Pressable>
            )}
          </RNView>
        )}

        <RNView style={styles.section}>
          <Text accessibilityRole="header" style={[styles.sectionTitle, { color: colors.text }]}>Workout averages</Text>
          <SegmentedControl<Metric> options={METRICS} selectedValue={metric} onValueChange={setMetric} />
          <RNView style={styles.metricCard}>
            {metric === 'time' && (
              <ChartCard
                empty={time.byDay.length > 0 ? null : 'No timed workouts in this range.'}
                label="Average workout time"
                value={time.averageMinutes !== null ? `${time.averageMinutes}m` : null}
                caption={timedCount > 0 ? `across ${plural(timedCount, 'workout')}` : null}
                footnote={time.excluded > 0 ? `${plural(time.excluded, 'workout')} over ${MAX_WORKOUT_SECONDS / 3600}h left out` : null}
                accessibilityLabel={`Workout time: ${
                  time.averageMinutes !== null ? `average ${time.averageMinutes} minutes. ` : ''
                }${time.byDay.map(d => `${d.label} ${d.value} minutes`).join(', ')}`}
              >
                <DayBarChart
                  bars={time.byDay.map(d => ({ label: d.label, value: d.value, valueLabel: `${d.value}m` }))}
                  average={time.averageMinutes}
                  averageLabel={time.averageMinutes !== null ? `Average ${time.averageMinutes}m` : undefined}
                />
              </ChartCard>
            )}
            {metric === 'volume' && (
              <ChartCard
                empty={vol.byDay.length > 0 ? null : 'No sets logged in this range.'}
                label="Volume per workout"
                value={vol.averageSets !== null ? `${vol.averageSets} sets` : null}
                caption={volCaption}
                accessibilityLabel={`Volume per workout: ${
                  vol.averageSets !== null ? `average ${vol.averageSets} sets, ${vol.averageExercises} exercises. ` : ''
                }${vol.byDay.map(d => `${d.label} ${d.value} sets, ${d.exercises} exercises`).join('; ')}`}
              >
                <PairedDayBarChart
                  legend={['Sets', 'Exercises']}
                  pairs={vol.byDay.map(d => ({ label: d.label, a: d.value, b: d.exercises }))}
                />
              </ChartCard>
            )}
            {metric === 'rest' && (
              <ChartCard
                empty={rst.byDay.length > 0 ? null : 'No rest times in this range.'}
                label="Planned rest"
                value={rst.averageSeconds !== null ? formatRest(rst.averageSeconds) : null}
                caption={restCount > 0 ? `across ${plural(restCount, 'workout')}` : null}
                accessibilityLabel={`Planned rest: ${
                  rst.averageSeconds !== null ? `average ${spokenRest(rst.averageSeconds)}. ` : ''
                }${rst.byDay.map(d => `${d.label} ${spokenRest(d.value)}`).join(', ')}`}
              >
                <DayBarChart
                  bars={rst.byDay.map(d => ({ label: d.label, value: d.value, valueLabel: formatRest(d.value) }))}
                  average={rst.averageSeconds}
                  averageLabel={rst.averageSeconds !== null ? `Average ${formatRest(rst.averageSeconds)}` : undefined}
                />
              </ChartCard>
            )}
          </RNView>
        </RNView>
      </>
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ScrollView style={{ marginTop: insets.top }} contentContainerStyle={[styles.content, { paddingTop: Spacing.sm }]}>
        <Text style={[styles.title, { color: colors.text }]} accessibilityRole="header">Insights</Text>

        <SegmentedControl<InsightRange> options={RANGES} selectedValue={range} onValueChange={changeRange} />

        <RNView style={styles.body}>{body()}</RNView>
      </ScrollView>

      {/* A body part's lifts */}
      <Modal
        visible={openPart !== null}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setOpenPart(null)}
        onDismiss={openPendingLift}
      >
        <View style={[styles.sheet, { backgroundColor: colors.groupedBackground }]}>
          <SheetHeader title={openPart?.label ?? ''} right={{ label: 'Done', emphasis: true, onPress: () => setOpenPart(null) }} />
          <ScrollView contentContainerStyle={styles.sheetContent}>
            <RNView style={[styles.group, { backgroundColor: colors.card, borderColor: colors.separator }]}>
              {(openPart?.lifts ?? []).map((l, i, all) => {
                const tone =
                  l.verdict === 'progressed' ? colors.successText : l.verdict === 'stalled' ? colors.warningText : colors.textSecondary;
                return (
                  <Pressable
                    key={l.exerciseId}
                    onPress={() => {
                      pendingLift.current = l.exerciseId;
                      setOpenPart(null);
                      // onDismiss is iOS only; elsewhere there's no sheet transition to wait for
                      if (Platform.OS !== 'ios') openPendingLift();
                    }}
                    style={({ pressed }) => [styles.liftRow, pressed && { backgroundColor: colors.fillPrimary }]}
                    accessibilityRole="button"
                    accessibilityLabel={`${l.name}, ${weight(l.weight)} ${unit} for ${l.reps} reps, ${VERDICT_LABEL[l.verdict]}`}
                  >
                    <RNView style={styles.liftText}>
                      <Text style={[styles.liftName, { color: colors.text }]}>{l.name}</Text>
                      <Text style={[styles.liftDetail, { color: colors.textSecondary }]}>
                        {weight(l.weight)} {unit} × {l.reps}
                      </Text>
                    </RNView>
                    <Text style={[styles.liftVerdict, { color: tone }]}>{VERDICT_LABEL[l.verdict]}</Text>
                    <Ionicons name="chevron-forward" size={16} color={colors.textTertiary} />
                    {i < all.length - 1 && <RNView style={[styles.separator, { backgroundColor: colors.separator }]} />}
                  </Pressable>
                );
              })}
            </RNView>
            <Text style={[styles.note, { color: colors.textSecondary, marginTop: Spacing.md }]}>
              Each lift compared with its previous session on the same workout: heavier, more reps at the same weight, or the same reps feeling easier is progress. Three sessions at one weight without that is a stall. Warm-ups don't count.
            </Text>
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { paddingHorizontal: Spacing.lg, paddingBottom: Spacing.xxxl, gap: Spacing.lg },
  body: { gap: Spacing.lg },
  legend: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: Spacing.sm, paddingBottom: Spacing.md, borderBottomWidth: StyleSheet.hairlineWidth },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs },
  dot: { width: 8, height: 8, borderRadius: 4 },
  summary: { padding: Spacing.lg, gap: Spacing.sm, borderWidth: StyleSheet.hairlineWidth, borderRadius: Radius.large },
  date: { ...Typography.footnote, fontWeight: '600' },
  // Reserve the plot while the new chart measures its width to keep the scroll position stable.
  metricCard: { minHeight: 300 },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between', gap: Spacing.xs },
  summaryStack: { gap: Spacing.xs },
  stat: { flexShrink: 1, gap: Spacing.xxs },
  statRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', flexWrap: 'wrap' },
  statLabel: { ...Typography.footnote },
  statValue: { ...Typography.title2, fontVariant: ['tabular-nums'] },
  title: { ...TextStyles.screenTitle },
  card: { borderRadius: Radius.large, borderWidth: StyleSheet.hairlineWidth, padding: Spacing.lg, gap: Spacing.xs },
  chipScroll: { marginHorizontal: -Spacing.lg },
  chips: { paddingHorizontal: Spacing.lg, gap: Spacing.sm },
  note: { ...Typography.footnote },
  section: { gap: Spacing.sm },
  sectionHeader: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', paddingRight: Spacing.xs },
  sectionTitle: { ...TextStyles.sectionTitle, paddingHorizontal: Spacing.xs },
  sectionCount: { ...Typography.footnote, fontVariant: ['tabular-nums'] },
  sectionNote: { ...Typography.footnote, fontWeight: '600', paddingHorizontal: Spacing.xs, marginTop: -Spacing.xs },
  group: { borderRadius: Radius.large, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  separator: { position: 'absolute', left: Spacing.lg, right: 0, bottom: 0, height: StyleSheet.hairlineWidth },
  showAll: { minHeight: 44, justifyContent: 'center', paddingHorizontal: Spacing.xs, alignSelf: 'flex-start', borderRadius: Radius.medium },
  showAllText: { ...Typography.body, fontWeight: '600' },
  empty: { alignItems: 'center', paddingVertical: Spacing.section, gap: Spacing.sm },
  emptyTitle: { ...Typography.headline },
  emptyText: { ...Typography.subhead, textAlign: 'center' },
  emptyAction: { marginTop: Spacing.md },
  sheet: { flex: 1 },
  sheetContent: { padding: Spacing.lg },
  liftRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, minHeight: 60, paddingLeft: Spacing.lg, paddingRight: Spacing.md },
  liftText: { flex: 1 },
  liftName: { ...Typography.body, fontWeight: '600' },
  // A logged weight × reps: Space Mono, as DESIGN.md's Logged-Number Rule asks
  liftDetail: { ...TextStyles.numericSmall, ...Typography.footnote },
  liftVerdict: { ...Typography.subhead, fontWeight: '600' },
});
