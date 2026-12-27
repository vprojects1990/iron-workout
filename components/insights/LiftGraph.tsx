import Animated, { FadeIn, useReducedMotion } from 'react-native-reanimated';
import { usePreference } from './Dashboard';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import Storage from 'expo-sqlite/kv-store';
import { useRouter } from 'expo-router';
import { Text, useColors } from '@/components/Themed';
import { Typography } from '@/constants/Typography';
import { Chip } from '@/components/ui/Chip';
import { SegmentedControl } from '@/components/ui';
import { LineChart } from '@/components/charts/LineChart';
import { convertWeight, type WeightUnit } from '@/hooks/useSettings';
import { strengthSeries, type StrengthMetric } from '@/utils/exerciseHistory';
import { strengthTrend, type strengthDashboard } from '@/utils/strength';
import { percent } from '@/utils/historyTools';
import { roundHalf } from '@/utils/records';

const metrics: { label: string; value: StrengthMetric }[] = [
  { label: 'Heaviest', value: 'heaviest' },
  { label: 'Est. 1RM', value: 'e1rm' },
  { label: 'Volume', value: 'volume' },
];
const ranges = { '1M': 1, '3M': 3, '6M': 6, '1Y': 12, All: 0 };
type Range = keyof typeof ranges;
const key = 'insights.liftGraph';
function preferences(): { id?: string; metric: StrengthMetric } {
  try {
    const saved = JSON.parse(Storage.getItemSync(key) ?? '{}');
    if (typeof saved.id === 'string' && metrics.some((m) => m.value === saved.metric)) return saved;
  } catch {
    /* A missing preference should never block Insights. */
  }
  return { metric: 'heaviest' };
}

export function LiftGraph({
  lifts,
  unit,
}: {
  lifts: ReturnType<typeof strengthDashboard>['lifts'];
  unit: WeightUnit;
}) {
  const colors = useColors();
  const reduce = useReducedMotion();
  const router = useRouter();
  const [initial] = useState(preferences);
  const [selection, setSelection] = useState(initial);
  const [range, setRange] = usePreference<Range>('liftRange', Object.keys(ranges) as Range[], '6M');
  const [picked, setPicked] = useState<string>();
  const { metric } = selection;
  const lift = lifts.find((l) => l.id === selection.id) ?? lifts[0]!;
  // Keep the restored selection in view without reshuffling chips under a finger.
  const choices = useMemo(() => {
    const first = lifts.find((l) => l.id === initial.id);
    return first ? [first, ...lifts.filter((l) => l !== first)] : lifts;
  }, [initial, lifts]);
  function choose(id: string, metric: StrengthMetric) {
    setSelection({ id, metric });
    setPicked(undefined);
    try {
      Storage.setItemSync(key, JSON.stringify({ id, metric }));
    } catch {
      /* Keep the in-memory choice. */
    }
  }
  const note = { ...Typography.footnote, color: colors.textSecondary };
  const { points, trend, best, change } = useMemo(() => {
    const { inWindow } = strengthSeries(lift.history, metric, ranges[range], new Date());
    const values = inWindow.map((p) => p.value);
    const points = inWindow.map(({ s, value, highlight }) => ({
      session: s,
      highlight,
      value: metric === 'volume' ? Math.round(convertWeight(value, unit)) : roundHalf(convertWeight(value, unit)),
      label: s.completedAt.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: '2-digit' }),
    }));
    return {
      points,
      trend: strengthTrend(values),
      best: points.reduce((max, p) => Math.max(max, p.value), 0),
      change: values.length > 1 ? percent(values[values.length - 1]!, values[0]!) : null,
    };
  }, [lift, metric, range, unit]);
  const last = points.length - 1;
  const index = points.findIndex((p) => p.session.sessionId === picked);
  const selected = index < 0 ? last : index;
  const point = points[selected];
  const fmt = (n: number) => n.toLocaleString(undefined, { maximumFractionDigits: 1 });
  const record = metric === 'volume' ? 'Volume high' : 'PR';
  return (
    <>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {choices.map((l) => (
          <Chip key={l.id} label={l.name} selected={l === lift} onPress={() => choose(l.id, metric)} />
        ))}
      </ScrollView>
      <SegmentedControl<StrengthMetric>
        options={metrics}
        accessibilityPrefix="Lift metric"
        selectedValue={metric}
        onValueChange={(m) => choose(lift.id, m)}
      />
      {point ? (
        <>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
            }}
          >
            <View>
              <Text style={Typography.title2}>
                {fmt(point.value)} {unit}
              </Text>
              <Text style={note}>
                {point.label}
                {point.highlight ? ' · ' + record : ''}
              </Text>
            </View>
            {change && (
              <View style={{ alignItems: 'flex-end' }}>
                <Text
                  style={[
                    Typography.headline,
                    { color: change.startsWith('+') ? colors.successText : colors.text },
                  ]}
                >
                  {change}
                </Text>
                <Text style={note}>Start to latest</Text>
              </View>
            )}
          </View>
          {last > 0 ? (
            <Animated.View key={lift.id + metric + range} entering={reduce ? undefined : FadeIn.duration(160)}>
              <LineChart
                accent={colors.tint}
                points={points}
                height={168}
                formatValue={fmt}
                accessibilityLabel={
                  lift.name + ', ' + metrics.find((m) => m.value === metric)?.label + ', ' + range
                }
                selectedIndex={selected}
                selectedDescription={
                  point.label + ', ' + fmt(point.value) + ' ' + unit + (point.highlight ? ', ' + record : '')
                }
                onSelect={(i) => setPicked(points[i]?.session.sessionId)}
              />
            </Animated.View>
          ) : (
            <Text style={note}>
              One result in this range. Choose a longer period or log another session to compare.
            </Text>
          )}
        </>
      ) : (
        <Text style={note}>
          {metric === 'e1rm' ? 'No weighted sets of 1–12 reps in this period.' : 'No results in this period.'}
        </Text>
      )}
      <SegmentedControl<Range>
        options={(Object.keys(ranges) as Range[]).map((value) => ({ label: value, value }))}
        accessibilityPrefix="Lift range"
        selectedValue={range}
        onValueChange={(v) => {
          setPicked(undefined);
          setRange(v);
        }}
      />
      {point && (
        <>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {[
              ['Starting', points[0]!.value],
              ['Current', points[last]!.value],
              ['Best', best],
            ].map(([label, value]) => (
              <View key={label} style={{ flex: 1 }}>
                <Text style={note}>{label}</Text>
                <Text style={Typography.headline}>
                  {fmt(Number(value))} {unit}
                </Text>
              </View>
            ))}
          </View>
          <Text style={note}>
            {points.length} {last ? 'sessions' : 'session'}
            {trend ? ' · ' + trend.label + ' (last 6)' : ''}
            {points.some((p) => p.highlight) && <Text style={{ color: colors.successText }}> ● {record}</Text>}
          </Text>
        </>
      )}
      <Pressable
        accessibilityRole="button"
        style={{ minHeight: 44, justifyContent: 'center' }}
        onPress={() => router.push({ pathname: '/exercise/[id]', params: { id: lift.id } })}
      >
        <Text style={[Typography.subhead, { color: colors.tint }]}>{lift.name} history ›</Text>
      </Pressable>
    </>
  );
}
