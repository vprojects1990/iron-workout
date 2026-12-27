import { Spark } from '@/components/charts/Compact';
import { weeklyCounts } from '@/utils/metricCharts';
import { percent } from '@/utils/historyTools';
import { stripDayPrefix } from '@/utils/nextWorkout';
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, ScrollView, Pressable, View as RNView, AccessibilityInfo } from 'react-native';
import { Stack, useLocalSearchParams } from 'expo-router';
import { Text, useColors } from '@/components/Themed';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { PRTag } from '@/components/ui/PRTag';
import { Skeleton, Bone, CardBones } from '@/components/ui/Skeleton';
import { Button } from '@/components/ui/Button';
import { LineChart, type SelectSource } from '@/components/charts/LineChart';
import { useExerciseHistory } from '@/hooks/useExerciseHistory';
import { useSettings, convertWeight, type WeightUnit } from '@/hooks/useSettings';
import { formatSets, sessionVolume, strengthSeries } from '@/utils/exerciseHistory';
import { roundHalf, E1RM_MAX_REPS } from '@/utils/records';
import { haptics } from '@/utils/haptics';
import { Typography, TextStyles, FontFamilies } from '@/constants/Typography';
import { Spacing, Radius } from '@/constants/Spacing';

type Metric = 'e1rm' | 'heaviest' | 'volume';

/** Only the chart is filtered. The session list keeps everything. */
const ranges = ['1M', '3M', '6M', '1Y', 'All'] as const;
type Range = typeof ranges[number];
const fmt = (n: number) => (Number.isInteger(n) ? n.toLocaleString() : n.toFixed(1));
const shortDate = (d: Date) => d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
const longDate = (d: Date) => d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });

/** One exercise's progress: chart (estimated 1RM, heaviest set or volume), bests, and every session. */
export default function ExerciseHistoryScreen() {
  const params = useLocalSearchParams<{ id: string | string[]; source?: string }>();
  const id = Array.isArray(params.id) ? params.id[0] : params.id;
  const colors = useColors();
  const { settings } = useSettings();
  const unit = settings.weightUnit as WeightUnit;
  const { exercise, sessions, loading, error, reload } = useExerciseHistory(id);
  const [metric, setMetric] = useState<Metric>('e1rm');

  const [range, setRange] = useState<Range>('1Y');
  const months = range === 'All' ? 0 : range === '1Y' ? 12 : parseInt(range,10);
  const period = months === 1 ? 'past month' : months ? `past ${months} months` : 'all time';

  const toDisplay = (kg: number) => convertWeight(kg, unit);

  const { points, hasOlder } = useMemo(() => {
    const { inWindow, hasOlder: older } = strengthSeries(sessions, metric, months, new Date());
    return {
      hasOlder: older,
      points: inWindow.map(({ s, value, highlight }) => ({
        value: metric === 'volume' ? Math.round(convertWeight(value, unit)) : roundHalf(convertWeight(value, unit)),
        label: shortDate(s.completedAt),
        highlight: metric !== 'volume' && highlight,
        session: s,
      })),
    };
  }, [sessions, unit, metric, months]);

  // The session the readout shows: picked on the chart, else the latest. Kept by session id, so
  // reloading the same data keeps the pick; changing metric starts over.
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const found = selectedId === null ? -1 : points.findIndex(p => p.session.sessionId === selectedId);
  const shownIndex = found >= 0 ? found : points.length - 1;
  const shown = points[shownIndex];
  const prior = points[shownIndex - 1];
  const describe = (p: (typeof points)[number]) =>
    `${fmt(p.value)} ${unit}${p.highlight ? ', personal record' : ''}, ${longDate(p.session.completedAt)}, ${p.session.templateName}`;
  const pointsRef = useRef(points);
  const describeRef = useRef(describe);
  useLayoutEffect(() => {
    pointsRef.current = points;
    describeRef.current = describe;
  });
  // Dense charts move a point every pixel: at most one tick per 50 ms, so a drag feels like detents, not a buzz
  const lastTick = useRef(0);
  const handleSelect = useCallback((i: number, source: SelectSource) => {
    const p = pointsRef.current[i];
    if (!p) return;
    setSelectedId(p.session.sessionId);
    if (source === 'accessibility') {
      // VoiceOver may read the old value before this re-renders, so say the new one
      AccessibilityInfo.announceForAccessibility(describeRef.current(p));
      return;
    }
    const now = Date.now();
    if (now - lastTick.current >= 50) {
      lastTick.current = now;
      haptics.selection();
    }
  }, []);
  const shownSets = shown ? formatSets(shown.session.sets, toDisplay) : '';
  const progress = prior && shown
    ? (percent(shown.value, prior.value) ?? 'Baseline') + ' · Previous ' + fmt(prior.value) + ' ' + unit + ' on ' + prior.label
    : '';
  const shownDescription = shown ? [describe(shown), progress].filter(Boolean).join('. ') : undefined;

  const bestVolume = useMemo(() => sessions.reduce((m, s) => Math.max(m, sessionVolume(s)), 0), [sessions]);
  const volumeText = (kg: number) => Math.round(toDisplay(kg)).toLocaleString() + ' ' + unit;
  const bestE1rm = useMemo(() => sessions.reduce((m, s) => Math.max(m, s.bestE1rm ?? 0), 0), [sessions]);
  const heaviest = useMemo(() => sessions.reduce((m, s) => Math.max(m, s.heaviest), 0), [sessions]);
  const [frequency,setFrequency]=useState(false);
  const counts=useMemo(()=>weeklyCounts(sessions,new Date()),[sessions]);
  const cards=useMemo(()=>[
    {id:'e1rm',label:'Best estimated 1RM',value:bestE1rm>0?fmt(roundHalf(toDisplay(bestE1rm)))+' '+unit:'None',values:sessions.map(s=>s.bestE1rm??0).filter(Boolean).slice(-8)},
    {id:'heaviest',label:'Heaviest set',value:heaviest>0?fmt(toDisplay(heaviest))+' '+unit:'None',values:sessions.map(s=>s.heaviest).filter(Boolean).slice(-8)},
    {id:'volume',label:'Best session volume',value:bestVolume?volumeText(bestVolume):'None',values:sessions.map(sessionVolume).filter(Boolean).slice(-8)},
    {id:'sessions',label:'Sessions',value:String(sessions.length),values:counts},
  ] as const,[sessions,unit,bestE1rm,heaviest,bestVolume,counts]);
  // Stats and the session list don't depend on the chart selection: built once per data change,
  // so scrubbing re-renders only the readout and the chart
  const details = useMemo(
    () => (
      <>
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
                {sessionVolume(s) > 0 && <Text style={[Typography.footnote, { color: colors.textSecondary }]}>
                  Volume · {volumeText(sessionVolume(s))}
                </Text>}
              </RNView>
            </RNView>
          ))}
        </RNView>
      </>
    ),
    // toDisplay depends only on unit
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [sessions, unit, colors, bestE1rm, heaviest, bestVolume]
  );

  const metricName = metric === 'volume' ? 'Session volume' : metric === 'e1rm' ? 'Estimated 1RM' : 'Heaviest set';
  const summary =
    points.length > 1
      ? `${metricName}, ${period}, ${fmt(points[0].value)} to ${fmt(points[points.length - 1].value)} ${unit} over ${points.length} sessions, best in that time ${fmt(
          Math.max(...points.map(p => p.value))
        )}`
      : metricName;

  return (
    <>
      <Stack.Screen
        options={{
          title: exercise?.name ?? 'Exercise',
          headerBackTitle: params.source === 'history' ? 'History' : 'Insights',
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
          // Shaped like the metric picker, chart, stats and sessions
          <Skeleton>
            <Bone height={32} radius={Radius.medium} />
            <Bone height={220} radius={Radius.large} />
            <CardBones rows={3} />
          </Skeleton>
        ) : error ? (
          <RNView style={styles.empty}>
            <Text style={[styles.message, { color: colors.textSecondary }]}>Couldn’t load this exercise’s history.</Text>
            <Button title="Try Again" variant="secondary" onPress={reload} />
          </RNView>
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
            <Text style={[Typography.footnote,{color:colors.textSecondary}]}>All-time results · Select a chart</Text>
            <RNView style={{flexDirection:'row',flexWrap:'wrap',justifyContent:'space-between',rowGap:8}}>
              {cards.map(card=>{
                const active=frequency?card.id==='sessions':card.id===metric;
                return <Pressable key={card.id} accessibilityRole="button" accessibilityState={{selected:active}}
                  accessibilityLabel={card.label+', '+card.value}
                  onPress={()=>{
                    setSelectedId(null);
                    setFrequency(card.id==='sessions');
                    if(card.id!=='sessions') setMetric(card.id);
                  }}
                  style={{width:'49%',padding:12,gap:4,borderWidth:1,borderRadius:14,backgroundColor:colors.card,borderColor:active?colors.tint:colors.separator}}>
                  <Text style={[Typography.footnote,{color:colors.textSecondary}]}>{card.label}</Text>
                  <Text style={Typography.headline}>{card.value}</Text>
                  <Spark values={card.values} width={104}/>
                </Pressable>
              })}
            </RNView>
            {frequency?<RNView style={[styles.card,{backgroundColor:colors.card,borderColor:colors.separator}]}>
              <Text style={Typography.headline}>Sessions per week</Text>
              <RNView style={{flexDirection:'row',alignItems:'flex-end',gap:8}}>
                {counts.map((count,i)=><RNView key={i} style={{flex:1,alignItems:'center',gap:5}}>
                  <Text style={Typography.footnote}>{count}</Text>
                  <RNView style={{width:'100%',height:Math.max(2,100*count/Math.max(1,...counts)),borderRadius:4,backgroundColor:count?colors.tint:colors.separator}}/>
                </RNView>)}
              </RNView>
              <RNView style={{flexDirection:'row',justifyContent:'space-between'}}>
                <Text style={Typography.footnote}>7 weeks ago</Text><Text style={Typography.footnote}>This week</Text>
              </RNView>
            </RNView>:<>
            <SegmentedControl<Range>
              options={ranges.map(value => ({ label: value, value }))}
              selectedValue={range}
              onValueChange={value => { setSelectedId(null); setRange(value); }}
            />
            <RNView style={[styles.card, { backgroundColor: colors.card, borderColor: colors.separator }]}>
              {shown && points.length > 1 ? (
                <RNView style={styles.readout} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
                  {prior && <Text style={[Typography.footnote, { color: shown.value > prior.value ? colors.successText : shown.value < prior.value ? colors.error : colors.textSecondary }]}>
                    {progress}
                  </Text>}
                  <RNView style={styles.readoutTop}>
                    <Text style={[styles.readoutValue, { color: colors.text }]}>
                      {fmt(shown.value)} <Text style={[styles.readoutUnit, { color: colors.textSecondary }]}>{unit}</Text>
                    </Text>
                    {shown.highlight ? <PRTag /> : null}
                  </RNView>
                  <Text style={[styles.readoutMeta, { color: colors.textSecondary }]} numberOfLines={1}>
                    {longDate(shown.session.completedAt)} · {stripDayPrefix(shown.session.templateName)}
                  </Text>
                  <Text style={[styles.readoutMeta, { color: colors.text }]} numberOfLines={2}>
                    {shownSets}
                  </Text>
                </RNView>
              ) : (
                <Text style={[styles.unit, { color: colors.textSecondary }]}>{unit}</Text>
              )}
              {points.length > 1 ? (
                <LineChart
                  points={points}
                  formatValue={fmt}
                  accessibilityLabel={summary}
                  selectedIndex={shownIndex}
                  onSelect={handleSelect}
                  selectedDescription={shownDescription}
                />
              ) : (
                <Text style={[styles.message, { color: colors.textSecondary }]}>
                  {points.length === 0 && hasOlder
                    ? `No sessions in the ${period}. Older ones are listed below.`
                    : points.length === 1 && hasOlder
                    ? `Only one session in the ${period}. Older ones are listed below.`
                    : points.length === 1
                    ? 'First result: ' + fmt(points[0].value) + ' ' + unit + '. Log another session to compare.'
                    : metric === 'e1rm'
                      ? `No sets of ${E1RM_MAX_REPS} reps or fewer with weight yet.`
                      : 'Log a working set with weight to start this chart.'}
                </Text>
              )}
              {points.length > 1 ? (
                <RNView style={styles.legend} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                  {points.some(p => p.highlight) ? (
                    <>
                      <RNView style={[styles.legendDot, { backgroundColor: colors.prBadge }]} />
                      <Text style={[styles.legendText, { color: colors.textSecondary }]}>Personal record</Text>
                    </>
                  ) : null}
                  <Text style={[styles.legendText, styles.legendRange, { color: colors.textTertiary }]}>
                    {period[0]!.toUpperCase() + period.slice(1)}
                  </Text>
                </RNView>
              ) : null}
            </RNView>

            {metric === 'volume' && (
              <Text style={[styles.metricNote, { color: colors.textSecondary }]}>
                Session volume adds up weight × reps across working sets for this exercise. Warm-ups are excluded.
              </Text>
            )}
            {metric === 'e1rm' ? (
              // Says what the number is, without a tap: the term is jargon to most lifters
              <Text style={[styles.metricNote, { color: colors.textSecondary }]}>
                Estimated 1RM is the most you could likely lift for one rep, worked out from each session’s best set of {E1RM_MAX_REPS} reps or fewer.
              </Text>
            ) : null}

            </>}
            {details}
          </>
        )}
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: Spacing.lg,
    paddingBottom: Spacing.xxxl,
    gap: Spacing.lg,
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
  readout: {
    gap: 2,
    marginBottom: Spacing.xs,
  },
  readoutTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  readoutValue: {
    ...Typography.title2,
    fontVariant: ['tabular-nums'],
  },
  readoutUnit: {
    ...Typography.subhead,
  },
  readoutMeta: {
    ...Typography.footnote,
  },
  metricNote: {
    ...Typography.footnote,
    marginTop: -Spacing.sm,
    paddingHorizontal: Spacing.xs,
  },
  legend: {
    flexDirection: 'row',
    // Wraps at large text sizes instead of running past the card edge
    flexWrap: 'wrap',
    rowGap: Spacing.xxs,
    alignItems: 'center',
    gap: Spacing.xs,
    marginTop: Spacing.xs,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  // Pushed to the right end of the legend row
  legendRange: {
    marginLeft: 'auto',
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
