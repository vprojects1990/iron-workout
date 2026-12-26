import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Text, useColors } from '@/components/Themed';
import { Typography } from '@/constants/Typography';
import { SegmentedControl } from '@/components/ui';
import type { InsightsData } from '@/hooks/useInsights';
import { convertWeight, type WeightUnit } from '@/hooks/useSettings';
import { strengthDashboard } from '@/utils/strength';
import { roundHalf } from '@/utils/records';

const date = (d: Date) => d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: '2-digit' });

export function Strength({ data, unit }: { data: InsightsData; unit: WeightUnit }) {
  const colors = useColors();
  const router = useRouter();
  const { lifts, timeline } = useMemo(() => strengthDashboard(data), [data]);
  const [tab, setTab] = useState<'lifts' | 'timeline'>('lifts');
  const [limit, setLimit] = useState(3);
  const note = { ...Typography.footnote, color: colors.textSecondary };
  const row = { borderTopWidth: 0.5, borderColor: colors.separator, paddingVertical: 12, gap: 5 };
  const weight = (kg: number) => convertWeight(kg, unit).toLocaleString() + ' ' + unit;
  const count = tab === 'lifts' ? lifts.length : timeline.length;
  if (!lifts.length) return null;
  return (
    <View style={{ backgroundColor: colors.card, borderRadius: 16, padding: 16, gap: 10 }}>
      <Text style={Typography.headline}>Personal records · All time</Text>
      <SegmentedControl<'lifts' | 'timeline'>
        options={[
          { label: 'Best lifts', value: 'lifts' },
          { label: 'Timeline', value: 'timeline' },
        ]}
        selectedValue={tab}
        onValueChange={(v) => {
          setTab(v);
          setLimit(3);
        }}
      />
      {tab === 'lifts' ? (
        <>
          <Text style={note}>Tap a lift to explore its strength chart.</Text>
          {lifts.slice(0, limit).map((l) => (
            <Pressable
              key={l.id}
              accessibilityRole="button"
              style={row}
              onPress={() => router.push({ pathname: '/exercise/[id]', params: { id: l.id } })}
            >
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Text style={[Typography.headline, { flex: 1 }]}>{l.name}</Text>
                <Text style={Typography.headline}>{weight(l.maxWeight)} ›</Text>
              </View>
              <Text style={note}>Heaviest · {date(l.weightDate)}</Text>
              {l.maxE1rm > 0 && (
                <Text style={note}>
                  Est. 1RM · {roundHalf(convertWeight(l.maxE1rm, unit))} {unit} · {date(l.estimateDate)}
                </Text>
              )}
              <Text style={note}>
                Best set volume · {weight(l.volume)} · {date(l.volumeDate)}
              </Text>
              {l.trend && (
                <Text
                  style={[Typography.subhead, { color: l.trend.change >= 2 ? colors.successText : colors.text }]}
                >
                  {l.trend.label} · {l.trend.change > 0 ? '+' : ''}
                  {l.trend.change}%
                </Text>
              )}
            </Pressable>
          ))}
          <Text style={note}>
            Trends compare median estimated 1RM across the last three eligible sessions and the three before.
            Changes under 2% count as a plateau.
          </Text>
        </>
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
      {count > 3 && (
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
