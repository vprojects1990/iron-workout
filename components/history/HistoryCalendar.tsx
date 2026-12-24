import { monthStats } from '@/utils/historyTools';
import { convertWeight, type WeightUnit } from '@/hooks/useSettings';
import type { WorkoutHistoryItem } from '@/types';
import { useMemo, useState } from 'react';
import { Pressable, View, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Text, useColors } from '@/components/Themed';
import { Typography } from '@/constants/Typography';
import { startOfDay } from '@/utils/historyRange';

type Props = { sessions?: WorkoutHistoryItem[]; unit?: WeightUnit; dates: Date[]; selected?: Date; onPick: (date: Date) => void };

export function HistoryCalendar({ sessions, unit = 'kg', dates, selected, onPick }: Props) {
  const colors = useColors();
  const today = new Date();
  const [anchor, setAnchor] = useState(selected ?? today);
  const year = anchor.getFullYear();
  const month = anchor.getMonth();
  const first = new Date(year, month, 1);
  const stats = monthStats(sessions ?? [], first);
  const offset = (first.getDay() + 6) % 7;
  const days = new Date(year, month + 1, 0).getDate();
  const counts = useMemo(() => {
    const map = new Map<number, number>();
    for (const date of dates) {
      const key = startOfDay(date).getTime();
      map.set(key, (map.get(key) ?? 0) + 1);
    }
    return map;
  }, [dates]);
  const arrow = (delta: number) => (
    <Pressable accessibilityRole="button" accessibilityLabel={delta < 0 ? 'Previous month' : 'Next month'}
      style={styles.control} onPress={() => setAnchor(new Date(year, month + delta, 1))}>
      <Ionicons name={delta < 0 ? 'chevron-back' : 'chevron-forward'} size={20} color={colors.tint} />
    </Pressable>
  );
  return (
    <View>
      <View style={styles.row}>
        <Text style={[Typography.headline, { flex: 1 }]}>{first.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}</Text>
        <Pressable style={styles.control} accessibilityRole="button" onPress={() => setAnchor(today)}>
          <Text style={[Typography.subhead, { color: colors.tint }]}>Today</Text>
        </Pressable>
        {arrow(-1)}
        {arrow(1)}
      </View>
      {!!sessions && (
        <Text style={[Typography.footnote, { color: colors.textSecondary, marginBottom: 10 }]}>
          {stats.sessions} {stats.sessions === 1 ? 'workout' : 'workouts'} · {Math.round(convertWeight(stats.volume, unit)).toLocaleString()} {unit} · {stats.days}/{days} days trained
        </Text>
      )}
      <View style={styles.row}>
        {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => (
          <Text key={i} style={[styles.cell, Typography.footnote, { textAlign: 'center', color: colors.textSecondary }]}>{d}</Text>
        ))}
        {Array.from({ length: offset + days }, (_, i) => {
          if (i < offset) return <View key={i} style={styles.cell} />;
          const date = new Date(year, month, i - offset + 1);
          const count = counts.get(date.getTime()) ?? 0;
          const record = stats.records.has(date.getDate());
          const current = date.getTime() === startOfDay(today).getTime();
          const active = selected && startOfDay(selected).getTime() === date.getTime();
          return (
            <Pressable key={i} style={[styles.cell, styles.control]} disabled={!count}
              accessibilityRole="button" accessibilityState={{ disabled: !count, selected: !!active }}
              accessibilityLabel={date.toLocaleDateString('en-US', { dateStyle: 'long' }) + ', ' + count + (count === 1 ? ' workout' : ' workouts') + (record ? ', personal record' : '')}
              onPress={() => onPick(date)}>
              <View style={[styles.day, { borderColor: current ? colors.tint : 'transparent',
                backgroundColor: active ? colors.success + '30' : 'transparent' }]}>
                <Text maxFontSizeMultiplier={1.2} style={[Typography.subhead, { color: count ? colors.successText : colors.textSecondary, fontWeight: count ? '700' : '400' }]}>{date.getDate()}</Text>
                {record && <Text allowFontScaling={false} style={{ position: 'absolute', top: -4, right: -1, color: colors.tint, fontSize: 12 }}>★</Text>}
                {count > 0 && <View style={[styles.dot, { backgroundColor: colors.successText }]} />}
              </View>
            </Pressable>
          );
        })}
      </View>
      <Text style={[Typography.footnote, { color: colors.textSecondary }]}>Tap a marked day for workouts. ★ Personal record</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' },
  control: { minHeight: 44, paddingHorizontal: 10, alignItems: 'center', justifyContent: 'center' },
  cell: { width: '14.2857%' },
  day: { width: 38, height: 38, borderRadius: 19, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  dot: { position: 'absolute', bottom: 2, width: 4, height: 4, borderRadius: 2 },
});
