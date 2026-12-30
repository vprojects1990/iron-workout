import {useSyncExternalStore} from 'react';
import {getPreferences, subscribePreferences} from '@/utils/personalisation';
import {
  DashboardHelp,
  DashboardTabs,
  sections,
  usePreference,
  type Section,
} from '@/components/insights/Dashboard';
import Animated, { FadeIn, FadeOut, useReducedMotion } from 'react-native-reanimated';
import { useLocalSearchParams } from 'expo-router';
import { Spark } from '@/components/charts/Compact';
import { MuscleMap } from '@/components/insights/MuscleMap';
import { Strength } from '@/components/insights/Strength';
import { useState, useCallback, useMemo, useRef } from 'react';
import { StyleSheet, ScrollView, Pressable, Modal, Platform, View as RNView } from 'react-native';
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

  const [metric, setMetric] = usePreference<Metric>(
    'average',
    METRICS.map((m) => m.value),
    'time',
  );
  const [range, setRange] = usePreference<InsightRange>(
    'range',
    RANGES.map((r) => r.value),
    '12w',
  );
  const [section, setSection] = usePreference<Section>('section', sections, 'Overview');
  const offsets = useRef<Record<Section, number>>({ Overview: 0, Strength: 0, Muscles: 0 });
  const scroll = useRef<ScrollView>(null);
  const initialOffset = useMemo(() => ({ x: 0, y: offsets.current[section] }), [section]);
  const reduce = useReducedMotion();
  const { shortcut } = useLocalSearchParams<{ shortcut?: string }>();
  const consumed = useRef<string | undefined>(undefined);
  useFocusEffect(
    useCallback(() => {
      if (shortcut && shortcut !== consumed.current) {
        consumed.current = shortcut;
        offsets.current.Strength = 0;
        setSection('Strength');
        if (section === 'Strength') scroll.current?.scrollTo({ y: 0, animated: false });
      }
    }, [shortcut, setSection, section]),
  );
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
    }, [refetch, refetchProgress, refetchSettings]),
  );

  // The workout range is independent of the personal record chart.
  const insights = useMemo(() => {
    const now = new Date();
    const start = rangeStart(range, now, data.sessions);
    const sessions = inRange(data.sessions, start, now);
    const ids = new Set(sessions.map((s) => s.id));
    const sets = data.sets.filter((s) => ids.has(s.sessionId));
    return {
      start,
      now,
      sessions,
      sets,
      time: workoutTime(sessions),
      volume: volume(sessions, sets),
      rest: rest(sessions, sets),
      // Every workout, so the streak isn't cut off by the range; the plan is the latest workout's split
      consistency: consistency(
        data.sessions,
        start,
        now,
        plannedPerWeek(data.templates, data.sessions[0]?.templateId ?? null),
      ),
      // Your split's workouts only, in the same order as the bars
      dayOptions: splitDayOptions(sessions, data.templates),
    };
  }, [data, range]);

  const activeDay = dayFilter !== null && insights.dayOptions.some((o) => o.key === dayFilter) ? dayFilter : null;
  const parts = useMemo(
    () =>
      progressionByBodyPart(
        data.sessions,
        data.sets,
        data.exercises,
        insights.start,
        activeDay,
        (exerciseId, templateId) => (templateId ? (data.repMax.get(`${templateId}|${exerciseId}`) ?? null) : null),
      ),
    [data, insights.start, activeDay],
  );

  const equipmentPrefs = useSyncExternalStore(subscribePreferences, getPreferences).equipment;
  const attention = useMemo(
    () =>
      exerciseProgress
        .filter((p) => p.currentWeight !== null && describeProgress(p, unit).needsAttention)
        .sort((a, b) => Number(b.readyToIncrease) - Number(a.readyToIncrease)),
    [exerciseProgress, unit, equipmentPrefs],
  );
  const readyCount = attention.filter((p) => p.readyToIncrease).length;
  const shownAttention = showAllAttention ? attention : attention.slice(0, ATTENTION_PREVIEW);

  // Lifts by their latest verdict, across every body part
  const liftTotals = parts.reduce(
    (t, p) => ({
      progressed: t.progressed + p.progressed,
      held: t.held + p.held,
      stalled: t.stalled + p.stalled,
      total: t.total + p.total,
    }),
    { progressed: 0, held: 0, stalled: 0, total: 0 },
  );

  const { time, volume: vol, rest: rst, consistency: cons } = insights;
  const weight = (kg: number) => String(convertWeight(kg, unit));

  const previous = useMemo(() => {
    if (range === 'all') return null;
    const start = new Date(insights.start);
    const end = new Date(insights.now);
    const days = range === '4w' ? 28 : 84;
    start.setDate(start.getDate() - days);
    end.setDate(end.getDate() - days);
    // Don't treat weeks before logging began as zero-workout weeks.
    if (!data.sessions.some((row) => row.completedAt <= start)) return null;
    const sessions = inRange(data.sessions, start, end);
    if (!sessions.length) return null;
    const ids = new Set(sessions.map((row) => row.id));
    const sets = data.sets.filter((row) => ids.has(row.sessionId));
    return {
      count: sessions.length,
      time: workoutTime(sessions).averageMinutes,
      volume: volume(sessions, sets).averageSets,
      rest: rest(sessions, sets).averageSeconds,
    };
  }, [range, insights, data]);
  const rangePicker = (
    <SegmentedControl<InsightRange> options={RANGES} selectedValue={range} onValueChange={changeRange} />
  );
  const body = () => {
    if (!hasLoadedRef.current) {
      // Shaped like the charts and the lift list that follow
      return (
        <Skeleton>
          <Bone height={section === 'Muscles' ? 360 : section === 'Strength' ? 320 : 200} radius={Radius.large} />
          <Bone height={200} radius={Radius.large} />
          <CardBones header rows={3} />
        </Skeleton>
      );
    }
    if (error) {
      return (
        <RNView style={styles.empty}>
          <Text style={[styles.emptyTitle, { color: colors.text }]}>Couldn’t load insights</Text>
          <Button
            title="Try Again"
            variant="secondary"
            onPress={() => void refetch()}
            style={{ marginTop: Spacing.lg }}
          />
        </RNView>
      );
    }
    if (data.sessions.length === 0) {
      return (
        <RNView style={styles.empty}>
          <Ionicons name="analytics-outline" size={40} color={colors.textTertiary} />
          <Text style={[styles.emptyTitle, { color: colors.text }]}>Not enough data yet</Text>
          <Text style={[styles.emptyText, { color: colors.textSecondary }]}>
            {section === 'Muscles'
              ? 'Log working sets to see muscle volume.'
              : section === 'Strength'
                ? 'Log a weighted exercise to establish your first best.'
                : 'Complete a workout to see your weekly activity.'}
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

    if (section !== 'Strength' && !insights.sessions.length) {
      return (
        <RNView style={styles.empty}>
          <Text style={[styles.emptyTitle, { color: colors.text }]}>No workouts in this range</Text>
          <Button title="Show all history" variant="secondary" onPress={() => changeRange('all')} />
        </RNView>
      );
    }
    function delta(value: number | null, old: number | null | undefined, label: string) {
      if (value == null || old == null) return null;
      const diff = value - old;
      return diff === 0
        ? 'Same as prior period'
        : (diff > 0 ? '+' : '') +
            diff +
            ' ' +
            (Math.abs(diff) === 1 ? label.replace(/s$/, '') : label) +
            ' vs prior period';
    }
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
    const volCaption = [
      vol.averageExercises !== null ? `${vol.averageExercises} exercises` : null,
      tonnage ? `${tonnage} avg` : null,
    ]
      .filter(Boolean)
      .join(' · ');

    return (
      <>
        {section === 'Muscles' ? (
          <MuscleMap sessions={insights.sessions} sets={insights.sets} exercises={data.exercises} />
        ) : section === 'Strength' ? (
          <>
            <Strength data={data} unit={unit} />
            {/* Recommendations */}
            {attention.length > 0 && (
              <RNView style={styles.section}>
                <Text style={[styles.sectionTitle, { color: colors.text }]} accessibilityRole="header">
                  Recommendations
                </Text>

                {readyCount > 0 && (
                  // From every workout, not the range: what to do next session
                  <Text style={[styles.sectionNote, { color: colors.successText }]}>
                    {readyCount} {readyCount === 1 ? 'lift' : 'lifts'} ready to add weight
                  </Text>
                )}
                <RNView style={[styles.group, { backgroundColor: colors.card, borderColor: colors.separator }]}>
                  {shownAttention.map((p, i) => (
                    <ExerciseRow
                      key={p.exerciseId}
                      progress={p}
                      unit={unit}
                      isLast={i === shownAttention.length - 1}
                    />
                  ))}
                </RNView>
                {attention.length > ATTENTION_PREVIEW && (
                  <Pressable
                    onPress={() => setShowAllAttention((v) => !v)}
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

            {/* Lift progress */}
            <RNView style={styles.section}>
              <RNView style={styles.sectionHeader}>
                <Text style={[styles.sectionTitle, { color: colors.text }]} accessibilityRole="header">
                  Lift progress
                </Text>
                {liftTotals.total > 0 && (
                  <Text style={[styles.sectionCount, { color: colors.textSecondary }]}>
                    {plural(liftTotals.total, 'lift')}
                  </Text>
                )}
              </RNView>
              {rangePicker}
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
                  {rangePicker}
                  {insights.dayOptions.map((o) => (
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
                      ].map((item) => (
                        <RNView style={styles.legendItem} key={item.label}>
                          <RNView style={[styles.dot, { backgroundColor: item.color }]} />
                          <Text style={[styles.statLabel, { color: colors.textSecondary }]}>
                            {item.count} {item.label}
                          </Text>
                        </RNView>
                      ))}
                    </RNView>
                    {parts.map((part) => (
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
          </>
        ) : (
          <>
            {/* Consistency */}
            <ChartCard
              hero
              label="Weekly workouts"
              value={cons.perWeek !== null ? `${cons.perWeek} avg` : `${thisWeek} this week`}
              caption={[consCaption, previous ? delta(insights.sessions.length, previous.count, 'workouts') : null]
                .filter(Boolean)
                .join(' · ')}
              footnote={cons.plan === null ? 'Give your split days a weekday to see a plan line.' : null}
              accessibilityLabel={`Consistency: ${
                cons.perWeek !== null ? `averaging ${cons.perWeek} workouts a week` : 'first full week in progress'
              }, ${thisWeek} this week${
                cons.plan !== null
                  ? `, plan ${cons.plan}, streak ${cons.streak} ${cons.streak === 1 ? 'week' : 'weeks'}`
                  : ''
              }`}
            >
              <WeeklyBarChart
                plan={cons.plan}
                weeks={cons.weeks.map((w, i) => ({
                  value: w.count,
                  label:
                    i === cons.weeks.length - 1
                      ? 'This week'
                      : i === 0 && cons.weeks.length > 3
                        ? shortDate(w.start)
                        : undefined,
                  alignEnd: i === cons.weeks.length - 1 && cons.weeks.length > 1,
                }))}
              />
            </ChartCard>

            <RNView style={styles.section}>
              <Text accessibilityRole="header" style={[styles.sectionTitle, { color: colors.text }]}>
                Workout averages
              </Text>
              <SegmentedControl<Metric> options={METRICS} selectedValue={metric} onValueChange={setMetric} />
              <Animated.View
                key={metric}
                entering={reduce ? undefined : FadeIn.duration(160)}
                style={styles.metricCard}
              >
                {metric === 'time' && (
                  <ChartCard
                    empty={time.byDay.length > 0 ? null : 'No timed workouts in this range.'}
                    label="Average workout time"
                    value={time.averageMinutes !== null ? `${time.averageMinutes}m` : null}
                    caption={[
                      timedCount > 0 ? `across ${plural(timedCount, 'workout')}` : null,
                      delta(time.averageMinutes, previous?.time, 'min'),
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                    footnote={
                      time.excluded > 0
                        ? `${plural(time.excluded, 'workout')} over ${MAX_WORKOUT_SECONDS / 3600}h left out`
                        : null
                    }
                    accessibilityLabel={`Workout time: ${
                      time.averageMinutes !== null ? `average ${time.averageMinutes} minutes. ` : ''
                    }${time.byDay.map((d) => `${d.label} ${d.value} minutes`).join(', ')}`}
                  >
                    <DayBarChart
                      bars={time.byDay.map((d) => ({ label: d.label, value: d.value, valueLabel: `${d.value}m` }))}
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
                    caption={[volCaption, delta(vol.averageSets, previous?.volume, 'sets')]
                      .filter(Boolean)
                      .join(' · ')}
                    accessibilityLabel={`Volume per workout: ${
                      vol.averageSets !== null
                        ? `average ${vol.averageSets} sets, ${vol.averageExercises} exercises. `
                        : ''
                    }${vol.byDay.map((d) => `${d.label} ${d.value} sets, ${d.exercises} exercises`).join('; ')}`}
                  >
                    <PairedDayBarChart
                      legend={['Sets', 'Exercises']}
                      pairs={vol.byDay.map((d) => ({ label: d.label, a: d.value, b: d.exercises }))}
                    />
                  </ChartCard>
                )}
                {metric === 'rest' && (
                  <ChartCard
                    empty={rst.byDay.length > 0 ? null : 'No rest times in this range.'}
                    label="Planned rest"
                    value={rst.averageSeconds !== null ? formatRest(rst.averageSeconds) : null}
                    caption={[
                      restCount > 0 ? `across ${plural(restCount, 'workout')}` : null,
                      delta(rst.averageSeconds, previous?.rest, 'sec'),
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                    accessibilityLabel={`Planned rest: ${
                      rst.averageSeconds !== null ? `average ${spokenRest(rst.averageSeconds)}. ` : ''
                    }${rst.byDay.map((d) => `${d.label} ${spokenRest(d.value)}`).join(', ')}`}
                  >
                    <DayBarChart
                      bars={rst.byDay.map((d) => ({
                        label: d.label,
                        value: d.value,
                        valueLabel: formatRest(d.value),
                      }))}
                      average={rst.averageSeconds}
                      averageLabel={
                        rst.averageSeconds !== null ? `Average ${formatRest(rst.averageSeconds)}` : undefined
                      }
                    />
                  </ChartCard>
                )}
              </Animated.View>
            </RNView>
          </>
        )}
      </>
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <RNView style={{ paddingTop: insets.top, paddingHorizontal: 16, paddingBottom: 12, gap: 8 }}>
        <RNView style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text style={[styles.title, { color: colors.text }]} accessibilityRole="header">
            Insights
          </Text>
          <DashboardHelp section={section} />
        </RNView>
        <DashboardTabs value={section} choose={setSection} />
      </RNView>
      <ScrollView
        key={section}
        ref={scroll}
        contentContainerStyle={styles.content}
        contentOffset={initialOffset}
        scrollEventThrottle={32}
        onScroll={(event) => {
          offsets.current[section] = Math.max(0, event.nativeEvent.contentOffset.y);
        }}
      >
        <Animated.View
          exiting={reduce ? undefined : FadeOut.duration(110)}
          entering={reduce ? undefined : FadeIn.duration(190)}
          style={styles.body}
        >
          {section !== 'Strength' && rangePicker}
          {body()}
        </Animated.View>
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
          <SheetHeader
            title={openPart?.label ?? ''}
            right={{ label: 'Done', emphasis: true, onPress: () => setOpenPart(null) }}
          />
          <ScrollView contentContainerStyle={styles.sheetContent}>
            <RNView style={[styles.group, { backgroundColor: colors.card, borderColor: colors.separator }]}>
              {(openPart?.lifts ?? []).map((l, i, all) => {
                const tone =
                  l.verdict === 'progressed'
                    ? colors.successText
                    : l.verdict === 'stalled'
                      ? colors.warningText
                      : colors.textSecondary;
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
                    <Spark width={54} values={l.weightTrend} />
                    <Text style={[styles.liftVerdict, { color: tone }]}>{VERDICT_LABEL[l.verdict]}</Text>
                    <Ionicons name="chevron-forward" size={16} color={colors.textTertiary} />
                    {i < all.length - 1 && (
                      <RNView style={[styles.separator, { backgroundColor: colors.separator }]} />
                    )}
                  </Pressable>
                );
              })}
            </RNView>
            <Text style={[styles.note, { color: colors.textSecondary, marginTop: Spacing.md }]}>
              Each lift compared with its previous session on the same workout: heavier, more reps at the same
              weight, or the same reps feeling easier is progress. Three sessions at one weight without that is a
              stall. Warm-ups don't count.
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
  legend: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: Spacing.sm,
    paddingBottom: Spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs },
  dot: { width: 8, height: 8, borderRadius: 4 },
  // Reserve the plot while the new chart measures its width to keep the scroll position stable.
  metricCard: { minHeight: 300 },
  statLabel: { ...Typography.footnote },
  title: { ...TextStyles.screenTitle, fontSize: 32, lineHeight: 39 },
  card: {
    borderRadius: Radius.large,
    borderWidth: StyleSheet.hairlineWidth,
    padding: Spacing.lg,
    gap: Spacing.xs,
  },
  chipScroll: { marginHorizontal: -Spacing.lg },
  chips: { paddingHorizontal: Spacing.lg, gap: Spacing.sm },
  note: { ...Typography.footnote },
  section: { gap: 12, marginTop: 8 },
  sectionHeader: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    paddingRight: Spacing.xs,
  },
  sectionTitle: { ...TextStyles.sectionTitle, fontSize: 18, paddingHorizontal: Spacing.xs },
  sectionCount: { ...Typography.footnote, fontVariant: ['tabular-nums'] },
  sectionNote: {
    ...Typography.footnote,
    fontWeight: '600',
    paddingHorizontal: Spacing.xs,
    marginTop: -Spacing.xs,
  },
  group: { borderRadius: Radius.large, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  separator: { position: 'absolute', left: Spacing.lg, right: 0, bottom: 0, height: StyleSheet.hairlineWidth },
  showAll: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: Spacing.xs,
    alignSelf: 'flex-start',
    borderRadius: Radius.medium,
  },
  showAllText: { ...Typography.body, fontWeight: '600' },
  empty: { alignItems: 'center', paddingVertical: Spacing.section, gap: Spacing.sm },
  emptyTitle: { ...Typography.headline },
  emptyText: { ...Typography.subhead, textAlign: 'center' },
  emptyAction: { marginTop: Spacing.md },
  sheet: { flex: 1 },
  sheetContent: { padding: Spacing.lg },
  liftRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    minHeight: 60,
    paddingLeft: Spacing.lg,
    paddingRight: Spacing.md,
  },
  liftText: { flex: 1 },
  liftName: { ...Typography.body, fontWeight: '600' },
  // A logged weight × reps: Space Mono, as DESIGN.md's Logged-Number Rule asks
  liftDetail: { ...TextStyles.numericSmall, ...Typography.footnote },
  liftVerdict: { ...Typography.subhead, fontWeight: '600' },
});
