import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { Text, useColors } from '@/components/Themed';
import { LineChart } from '@/components/charts/LineChart';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { useWorkoutHistory } from '@/hooks/useWorkoutHistory';
import { convertWeight, type WeightUnit } from '@/hooks/useSettings';
import { workoutTrends } from '@/utils/metricCharts';
import { percent } from '@/utils/historyTools';
import { Typography } from '@/constants/Typography';

export function FinishTrend({ id, unit }: { id: string; unit: WeightUnit }) {
  const c = useColors();
  const { history } = useWorkoutHistory();
  const [metric, setMetric] = useState<'Volume' | 'Duration' | 'Sets'>('Volume');
  const rows = useMemo(() => workoutTrends(history).get(id) ?? [], [history, id]);
  if (rows.length < 2) return null;
  const points = rows
    .filter((r) => metric !== 'Duration' || r.durationSeconds > 0)
    .map((r) => ({
      label: r.completedAt.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }),
      value:
        metric === 'Volume'
          ? convertWeight(r.totalVolume, unit)
          : metric === 'Sets'
            ? r.totalSets
            : r.durationSeconds / 60,
    }));
  const latest = points[points.length - 1]?.value ?? 0;
  const delta = percent(latest, points[points.length - 2]?.value ?? 0);
  const fmt = (n: number) => n.toLocaleString(undefined, { maximumFractionDigits: 1 });
  const suffix = metric === 'Volume' ? unit : metric === 'Duration' ? 'min' : 'sets';
  const caption = fmt(latest) + ' ' + suffix + (delta ? ' · ' + delta + ' vs previous' : '');
  return (
    <View
      style={{
        alignSelf: 'stretch',
        marginVertical: 16,
        padding: 14,
        gap: 10,
        borderRadius: 16,
        backgroundColor: c.card,
      }}
    >
      <Text style={Typography.headline}>Matching workouts</Text>
      <SegmentedControl
        options={(['Volume', 'Duration', 'Sets'] as const).map((value) => ({ value, label: value }))}
        selectedValue={metric}
        onValueChange={setMetric}
      />
      {points.length >= 2 && points.length === rows.length ? (
        <>
          <Text style={Typography.subhead}>{caption}</Text>
          <LineChart
            points={points}
            height={110}
            accent={c.tint}
            formatValue={fmt}
            accessibilityLabel={caption + ', ' + points.map((p) => p.label + ' ' + fmt(p.value)).join(', ')}
          />
          <Text style={[Typography.footnote, { color: c.textSecondary }]}>
            Last {points.length} sessions including this workout
          </Text>
        </>
      ) : (
        <Text>Duration missing for a matching workout.</Text>
      )}
    </View>
  );
}
