import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, useReducedMotion } from 'react-native-reanimated';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Svg, { Circle, Line, Path, Text as Label } from 'react-native-svg';
import { Text, useColors } from '@/components/Themed';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Typography } from '@/constants/Typography';
import { Radius, Spacing } from '@/constants/Spacing';
import { convertWeight, type WeightUnit } from '@/hooks/useSettings';
import type { WorkoutHistoryItem } from '@/types';
import type { DateRange } from '@/utils/historyRange';
import { historyProgress, progressChange, type Metric, type Period } from '@/utils/historyProgress';

const metrics: Metric[] = ['workouts', 'sets', 'volume'];
const names = { workouts: 'Workouts', sets: 'Sets', volume: 'Volume' };
const shortDate = (d: Date) => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
const dayNames = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const pad = 15;
const floor = 87;

type Props = { rows: WorkoutHistoryItem[]; range: DateRange | null; today: number; unit: WeightUnit };

export function HistoryProgress({ rows, range, today, unit }: Props) {
  const colors = useColors();
  const reduced = useReducedMotion();
  const [period, setPeriod] = useState<Period>('week');
  const [metric, setMetric] = useState<Metric>('volume');
  const [width, setWidth] = useState(0);
  const data = useMemo(() => historyProgress(rows, new Date(today), period, range), [rows, today, period, range]);
  const { current, previous, span } = data;
  const last = current.length - 1;
  const [cursor, setCursor] = useState<{ data: typeof data; index: number } | null>(null);
  const index = cursor?.data === data ? cursor.index : last;
  const prior = previous[Math.min(index, previous.length - 1)];
  const value = (n: number, key = metric) => key === 'volume' ? Math.round(convertWeight(n, unit)) : n;
  const format = (n: number) => value(n).toLocaleString() + (metric === 'volume' ? ' ' + unit : '');
  const prev = prior[metric];
  const now = current[index][metric];
  const max = Math.max(1, current[last][metric], previous[previous.length - 1][metric]);
  const x = (i: number) => pad + (span === 1 ? 0.5 : i / (span - 1)) * (width - pad * 2);
  const y = (n: number) => floor - 77 * n / max;
  const path = (days: typeof current) => days.map((day, i) =>
    (i ? 'L' : 'M') + x(i) + ' ' + y(day[metric])).join(' ');
  const gesture = useMemo(() => {
    const select = (px: number) => {
      const day = Math.round((px - pad) / Math.max(1, width - 2 * pad) * (span - 1));
      const next = Math.max(0, Math.min(day, last));
      setCursor(old => old?.data === data && old.index === next ? old : { data, index: next });
    };
    return Gesture.Race(
      Gesture.Pan().runOnJS(true).activeOffsetX([-5, 5]).failOffsetY([-10, 10])
        .onStart(e => select(e.x)).onUpdate(e => select(e.x)),
      Gesture.Tap().runOnJS(true).maxDistance(10).onEnd((e, ok) => { if (ok) select(e.x); })
    );
  }, [width, span, last, data]);
  const week = !range && period === 'week';
  const ticks = week ? dayNames : Array.from({ length: Math.min(span, range ? 4 : 6) }, (_, i) => {
    const pos = Math.round(i * (span - 1) / Math.max(1, Math.min(span, range ? 4 : 6) - 1));
    return range ? shortDate(current[pos].date) : String(pos + 1);
  });
  const baseline = range ? (span === 1 ? 'previous day' : 'previous period') : week ? 'last week' : 'last month';
  const comparison = progressChange(value(now), value(prev), metric);
  const currentLabel = shortDate(current[index].date) + ' · ' + format(now);
  const previousLabel = shortDate(prior.date) + ' · ' + format(prev);
  return (
    <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.separator }]}>
      {range ? (
        <Text style={Typography.headline}>{last ? shortDate(current[0].date) + ' – ' : ''}{shortDate(current[last].date)}</Text>
      ) : (
        <SegmentedControl<Period>
          options={[{ label: 'This Week', value: 'week' }, { label: 'This Month', value: 'month' }]}
          selectedValue={period} onValueChange={setPeriod} />
      )}
      <View style={styles.metrics}>
        {metrics.map(key => {
          const selected = key === metric;
          const label = names[key] + (key === 'volume' ? ' (' + unit + ')' : '');
          const total = value(current[last][key], key).toLocaleString();
          return (
            <Pressable key={key} accessibilityRole="button" accessibilityLabel={names[key]}
              accessibilityValue={{ text: total + (key === 'volume' ? ' ' + unit : '') }}
              accessibilityState={{ selected }} onPress={() => setMetric(key)}
              style={[styles.metric, selected && { backgroundColor: colors.success + '1C' }]}>
              <Text maxFontSizeMultiplier={1.3} style={[Typography.footnote, { textAlign: 'center', color: selected ? colors.successText : colors.textSecondary }]}>{label}</Text>
              <Text numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.4}
                style={[styles.total, { color: selected ? colors.successText : colors.text }]}>{total}</Text>
            </Pressable>
          );
        })}
      </View>
      {span === 1 ? (
        <View style={{ gap: Spacing.sm }}>
          {[current[0], previous[0]].map((day, i) => (
            <View key={i} style={{ gap: Spacing.xs }}>
              <View style={styles.legend}>
                <Text style={[styles.key, { color: colors.textSecondary }]}>{i ? 'Previous day' : 'Selected day'} · {shortDate(day.date)}</Text>
                <Text style={[styles.key, { color: colors.text }]}>{format(day[metric])}</Text>
              </View>
              <View style={{ height: 7, borderRadius: 4, backgroundColor: colors.fillPrimary, overflow: 'hidden' }}>
                <Animated.View key={metric} entering={reduced ? undefined : FadeIn.duration(210)}
                  style={{ height: 7, borderRadius: 4, width: (day[metric] / max * 100 + '%') as `${number}%`,
                    backgroundColor: i ? colors.textTertiary : colors.success }} />
              </View>
            </View>
          ))}
        </View>
      ) : (
        <>
          <View style={styles.legend}>
            <Text style={[styles.key, { color: colors.successText }]}>━ {currentLabel}</Text>
            <Text style={[styles.key, { color: colors.textSecondary }]}>┄ {previousLabel}</Text>
          </View>
          <GestureDetector gesture={gesture}>
            <View accessible accessibilityRole="adjustable" accessibilityLabel="Cumulative progress"
              accessibilityHint="Adjust to compare a different day"
              accessibilityValue={{ text: names[metric] + ', ' + currentLabel + ', previous ' + previousLabel }}
              accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
              onAccessibilityAction={e => setCursor({ data, index: Math.max(0, Math.min(last, index + (e.nativeEvent.actionName === 'increment' ? 1 : -1))) })}
              onLayout={e => setWidth(e.nativeEvent.layout.width)} style={{ height: 112 }}>
              {width > pad * 2 && (
                <Animated.View key={period + metric + String(!!range)} entering={reduced ? undefined : FadeIn.duration(210)}>
                  <Svg width={width} height={112}>
                    {[0, 0.5, 1].map(f => <Line key={f} x1={pad} x2={width - pad} y1={y(max*f)} y2={y(max*f)} stroke={colors.separator} strokeWidth={0.6} />)}
                    <Path d={path(previous)} stroke={colors.textSecondary} strokeWidth={2} strokeDasharray="5 5" fill="none" />
                    <Path d={path(current)} stroke={colors.success} strokeWidth={3} strokeLinejoin="round" fill="none" />
                    <Line x1={x(index)} x2={x(index)} y1={7} y2={floor} stroke={colors.textTertiary} strokeDasharray="2 4" />
                    <Circle cx={x(Math.min(index, previous.length - 1))} cy={y(prev)} r={4} stroke={colors.textSecondary} strokeWidth={2} fill={colors.card} />
                    <Circle cx={x(index)} cy={y(now)} r={5} fill={colors.success} stroke={colors.card} strokeWidth={1.5} />
                    {ticks.map((tick, i) => (
                      <Label key={i} x={range && ticks.length > 1 ? 23 + (width - 46) * i / (ticks.length - 1) :
                        x(Math.round(i * (span - 1) / Math.max(1, ticks.length - 1)))}
                        y={105} textAnchor="middle" fontSize={11} fill={colors.textSecondary}>{tick}</Label>
                    ))}
                  </Svg>
                </Animated.View>
              )}
            </View>
          </GestureDetector>
        </>
      )}
      <Text style={[Typography.footnote, { color: colors.textSecondary }]}>
        <Text style={{ color: now > prev && prev > 0 ? colors.successText : colors.text, fontWeight: '600' }}>{comparison}</Text>
        {prev > 0 ? ' vs ' + baseline + (range ? '' : ' through ' + (week ? dayNames[index] : shortDate(prior.date))) : ''}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: Spacing.md, gap: Spacing.sm, marginBottom: Spacing.md, borderRadius: Radius.large, borderWidth: StyleSheet.hairlineWidth },
  metrics: { flexDirection: 'row', gap: 3 },
  metric: { flex: 1, paddingVertical: 7, paddingHorizontal: 3, justifyContent: 'center', alignItems: 'center', borderRadius: Radius.medium },
  total: { ...Typography.title2, fontVariant: ['tabular-nums'], marginTop: 2 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 4 },
  key: { ...Typography.footnote, fontVariant: ['tabular-nums'] },
});
