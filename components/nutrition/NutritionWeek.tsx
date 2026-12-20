import React, { useState } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { useColors } from '@/components/Themed';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Typography } from '@/constants/Typography';
import { Radius, Spacing } from '@/constants/Spacing';
import { getDayLabel, isFutureDate } from '@/utils/mealDates';
import type { MacroTotals, WeekDaySummary } from '@/hooks/useMealTracking';

interface Props {
  days: WeekDaySummary[];
  targets: MacroTotals;
  selected: string;
  onSelect: (date: Date) => void;
}

type Metric = 'calories' | 'protein';
const HEIGHT = 112;

export function NutritionWeek({ days, targets, selected, onSelect }: Props) {
  const colors = useColors();
  const [metric, setMetric] = useState<Metric>('calories');
  const energy = metric === 'calories';
  const target = targets[metric];
  const unit = energy ? 'kcal' : 'g';
  const values = days.map(day => energy ? day.totalCalories : day.totalProtein);
  const logged = values.filter((_, i) => days[i].mealCount > 0);
  const average = logged.length ? Math.round(logged.reduce((a, b) => a + b, 0) / logged.length) : null;
  const scale = HEIGHT / Math.max(1, target, ...values);
  const dates = days.map(day => new Date(day.date + 'T00:00:00'));
  const range = dates.length ? [
    dates[0].toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }),
    dates[dates.length - 1].toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }),
  ].join(' – ') : '';
  const accent = energy ? colors.tint : colors.macroProteinText;

  return (
    <View style={[styles.card, { backgroundColor: colors.card }]}>
      <View style={styles.header}>
        <Text accessibilityRole="header" style={[Typography.headline, { color: colors.text }]}>Weekly overview</Text>
        <Text style={[Typography.footnote, { color: colors.textSecondary }]}>{range}</Text>
      </View>
      <SegmentedControl<Metric> options={[{ label: 'Calories', value: 'calories' }, { label: 'Protein', value: 'protein' }]}
        selectedValue={metric} onValueChange={setMetric} />
      <Text style={[Typography.subhead, { color: colors.textSecondary }]}>
        {average === null ? 'No meals logged this week' : (
          <><Text style={[Typography.title3, { color: colors.text }]}>{average.toLocaleString('en-US')} {unit}</Text>
            {` avg · ${logged.length} logged ${logged.length === 1 ? 'day' : 'days'}`}</>
        )}
      </Text>
      <View style={styles.chart}>
        {days.map((day, i) => {
          const date = dates[i];
          const future = isFutureDate(date);
          const active = day.date === selected;
          const value = values[i];
          const label = getDayLabel(date);
          return (
            <Pressable key={day.date} accessibilityRole="button" disabled={future}
              accessibilityState={{ selected: active, disabled: future }}
              accessibilityLabel={`${label} ${date.getDate()}, ${day.mealCount ? Math.round(value) + ' ' + unit : 'no meals'}`}
              onPress={() => onSelect(date)} style={({ pressed }) => [styles.column, { opacity: future ? 0.4 : pressed ? 0.6 : 1 }]}>
              <View style={styles.plot}>
                {day.mealCount ? (
                  <View style={[styles.bar, { backgroundColor: active ? accent : colors.chartBar, height: Math.max(2, value * scale) }]} />
                ) : <Text style={{ color: colors.textSecondary }}>–</Text>}
              </View>
              <Text adjustsFontSizeToFit numberOfLines={1} maxFontSizeMultiplier={1.3}
                style={[Typography.caption1, { color: active ? accent : colors.textSecondary, fontWeight: active ? '700' : '400' }]}>
                {label}
              </Text>
            </Pressable>
          );
        })}
        {target > 0 && <View pointerEvents="none" style={[styles.line, { top: HEIGHT - target * scale, borderColor: colors.textSecondary }]} />}
      </View>
      <Text style={[Typography.footnote, { color: colors.textSecondary }]}>
        {target > 0 ? `Target ${target.toLocaleString('en-US')} ${unit} · ` : ''}– No meals
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { marginTop: Spacing.lg, padding: Spacing.lg, gap: Spacing.md, borderRadius: Radius.large },
  header: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', columnGap: Spacing.sm },
  chart: { flexDirection: 'row' },
  column: { flex: 1, alignItems: 'center', gap: Spacing.xs },
  plot: { height: HEIGHT, width: '100%', justifyContent: 'flex-end', alignItems: 'center' },
  bar: { width: '62%', borderTopLeftRadius: 4, borderTopRightRadius: 4 },
  line: { position: 'absolute', left: 0, right: 0, borderTopWidth: 1.5, borderStyle: 'dashed' },
});
