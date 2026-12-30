import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Text, useColors } from '@/components/Themed';
import { Typography } from '@/constants/Typography';
import { SegmentedControl } from '@/components/ui';
import type { InsightsData } from '@/hooks/useInsights';
import { convertWeight, type WeightUnit } from '@/hooks/useSettings';
import { LiftPicker } from './LiftPicker';
import { LiftGraph, useLiftSelection } from './LiftGraph';
import { strengthDashboard } from '@/utils/strength';
import { roundHalf } from '@/utils/records';

const date = (d: Date) => d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: '2-digit' });

export function Strength({ data, unit }: { data: InsightsData; unit: WeightUnit }) {
  const colors = useColors();
  const router = useRouter();
  const { lifts, timeline: records } = useMemo(() => strengthDashboard(data), [data]);
  const [tab, setTab] = useState<'lifts' | 'timeline'>('lifts');
  const [limit, setLimit] = useState(3);
  const note = { ...Typography.footnote, color: colors.textSecondary };
  const row = { borderTopWidth: 0.5, borderColor: colors.separator, paddingVertical: 12, gap: 5 };
  const weight = (kg: number) => convertWeight(kg, unit).toLocaleString() + ' ' + unit;
  const { lift, metric, choose } = useLiftSelection(lifts);
  const timeline = records.filter((record) => record.id === lift?.id);
  const count = timeline.length;
  if (!lift)
    return (
      <Text style={{ color: colors.textSecondary }}>Log a weighted set to start your personal records chart.</Text>
    );
  return (
    <View style={{ backgroundColor: colors.card, borderRadius: 16, padding: 16, gap: 10 }}>
      <Text style={[Typography.headline, { fontSize: 18 }]}>Personal records</Text>
      <LiftPicker
        lifts={lifts}
        selected={lift}
        choose={(id) => {
          choose(id, metric);
          setLimit(3);
        }}
      />
      <SegmentedControl<'lifts' | 'timeline'>
        options={[
          { label: 'Progress', value: 'lifts' },
          { label: 'Timeline', value: 'timeline' },
        ]}
        selectedValue={tab}
        onValueChange={(v) => {
          setTab(v);
          setLimit(3);
        }}
      />
      {tab === 'lifts' ? (
        <LiftGraph
          key={lift.id + metric}
          lift={lift}
          unit={unit}
          metric={metric}
          onMetricChange={(m) => choose(lift.id, m)}
        />
      ) : (
        <>
          <Text style={note}>
            {count
              ? 'Tap a record to see the workout.'
              : 'Beat a previous weight or estimated 1RM to earn your first record.'}
          </Text>
          {timeline.slice(0, limit).map((t) => (
            <Pressable
              key={t.id + '|' + t.sessionId}
              style={row}
              accessibilityRole="button"
              onPress={() =>
                router.push({ pathname: '/history-action', params: { id: t.sessionId, mode: 'record' } })
              }
            >
              <Text style={Typography.headline}>{t.name} ›</Text>
              <Text style={note}>
                {date(t.date)} · {t.label} ·{' '}
                {t.label === 'Heaviest' ? weight(t.value) : roundHalf(convertWeight(t.value, unit)) + ' ' + unit}
              </Text>
            </Pressable>
          ))}
        </>
      )}
      {tab === 'timeline' && count > 3 && (
        <Pressable
          accessibilityRole="button"
          style={{ minHeight: 44, justifyContent: 'center' }}
          onPress={() => setLimit(limit < count ? limit + 10 : 3)}
        >
          <Text style={[Typography.headline, { color: colors.tint }]}>
            {limit < count ? 'Show more (' + (count - limit) + ')' : 'Show less'}
          </Text>
        </Pressable>
      )}
    </View>
  );
}
