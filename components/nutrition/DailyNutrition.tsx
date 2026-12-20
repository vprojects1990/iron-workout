import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useColors } from '@/components/Themed';
import { Typography } from '@/constants/Typography';
import { Spacing, Radius } from '@/constants/Spacing';
import type { MacroTotals } from '@/hooks/useMealTracking';

type Props = { totals: MacroTotals; targets: MacroTotals };

export function DailyNutrition({ totals, targets }: Props) {
  const colors = useColors();
  const rows = [
    ['calories', 'Calories', colors.tint],
    ['protein', 'Protein', colors.macroProteinText],
    ['carbs', 'Carbs', colors.macroCarbsText],
    ['fat', 'Fat', colors.macroFat],
  ] as const;

  return (
    <View style={[styles.card, { backgroundColor: colors.card }]}>
      {rows.map(([key, label, color]) => {
        const amount = Math.round(totals[key]);
        const goal = Math.round(targets[key]);
        const energy = key === 'calories';
        const unit = energy ? 'kcal' : 'g';
        const difference = goal - amount;
        const remaining = !goal ? 'No target' : difference === 0 ? 'Target met'
          : `${Math.abs(difference).toLocaleString('en-US')} ${unit} ${difference > 0 ? 'left' : 'over'}`;
        return (
          <View key={key} accessible accessibilityLabel={`${label}, ${amount} ${unit}, ${goal ? 'target ' + goal + ', ' : ''}${remaining}`}>
            <View style={styles.row}>
              <Text style={[key === 'protein' ? Typography.headline : Typography.subhead, { color: energy ? colors.textSecondary : color }]}>
                {label}
              </Text>
              {energy ? (
                <Text style={[styles.balance, { color: goal && difference < 0 ? colors.warningText : colors.text }]}>{remaining}</Text>
              ) : (
                <Text style={[styles.value, { color: colors.text }]}>
                  {amount}<Text style={{ color: colors.textSecondary }}>{goal ? ` / ${goal}` : ''} g</Text>
                  {goal && difference < 0 ? <Text style={{ color: colors.warningText }}> · {remaining}</Text> : null}
                </Text>
              )}
            </View>
            {energy && (
              <Text style={[styles.energy, { color: colors.text }]}>
                {amount.toLocaleString('en-US')}<Text style={[Typography.body, { color: colors.textSecondary }]}>
                  {goal ? ` / ${goal.toLocaleString('en-US')}` : ''} kcal
                </Text>
              </Text>
            )}
            {goal > 0 && (
              <View style={[styles.track, { backgroundColor: colors.fillSecondary, height: energy ? 10 : 6 }]}>
                <View style={{ backgroundColor: color, height: '100%', width: `${Math.min(100, 100 * amount / goal)}%`, borderRadius: 5 }} />
              </View>
            )}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: Spacing.lg, gap: Spacing.md, borderRadius: Radius.large, marginVertical: Spacing.sm },
  row: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'baseline', columnGap: Spacing.sm },
  balance: { ...Typography.subhead, fontWeight: '600', fontVariant: ['tabular-nums'] },
  energy: { ...Typography.title1, fontVariant: ['tabular-nums'] },
  value: { ...Typography.subhead, fontVariant: ['tabular-nums'], fontWeight: '600' },
  track: { marginTop: Spacing.xs, borderRadius: 5 },
});
