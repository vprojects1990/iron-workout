import { Spark } from '@/components/charts/Compact';
import { StyleSheet, useWindowDimensions, Pressable, View as RNView } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Text, useColors } from '@/components/Themed';
import type { ExerciseProgress } from '@/hooks/useProgressiveOverload';
import { convertWeight, type WeightUnit } from '@/hooks/useSettings';
import { describeProgress, type ProgressTone } from '@/components/insights/describeProgress';
import { Typography, TextStyles } from '@/constants/Typography';
import { Spacing } from '@/constants/Spacing';
import { haptics } from '@/utils/haptics';
import { EQUIPMENT_LABELS } from '@/constants/Labels';

function useToneColor() {
  const colors = useColors();
  return (tone: ProgressTone) =>
    tone === 'progress' ? colors.successText : tone === 'attention' ? colors.warningText : colors.textSecondary;
}

export function ExerciseRow({ progress, unit, isLast }: { progress: ExerciseProgress; unit: WeightUnit; isLast: boolean }) {
  const colors = useColors();
  const toneColor = useToneColor();
  const { width, fontScale } = useWindowDimensions();
  const stacked = width < 360 || fontScale > 1.2;
  const d = describeProgress(progress, unit);
  const router = useRouter();
  const weights = progress.weightTrend;
  const recent = weights.length > 2
    ? convertWeight(weights[0]!, unit) + ' → ' + convertWeight(weights[weights.length - 1]!, unit) + ' ' + unit
    : d.trend;
  const status = <Text style={[styles.statusLabel, { color: toneColor(d.tone) }]}>{d.label}</Text>;

  return (
    <Pressable
      style={({ pressed }) => [styles.exerciseRow, pressed && { backgroundColor: colors.fillPrimary }]}
      onPress={() => {
        haptics.tap();
        router.push({ pathname: '/exercise/[id]', params: { id: progress.exerciseId } });
      }}
      accessibilityRole="button"
      accessibilityLabel={`${progress.exerciseName}, ${d.label}. ${d.trend ?? ''}. ${d.reason}`}
      accessibilityHint="Shows the chart and every session"
    >
      <RNView style={styles.exerciseTop}>
        <RNView style={styles.exerciseNameBlock}>
          <Text style={[styles.exerciseName, { color: colors.text }]}>{progress.exerciseName}</Text>
          <Text style={[styles.exerciseMeta, { color: colors.textTertiary }]}>
            {EQUIPMENT_LABELS[progress.equipment as keyof typeof EQUIPMENT_LABELS] ?? progress.equipment}
          </Text>
          {stacked && status}
        </RNView>
        {!stacked && status}
        <Ionicons name="chevron-forward" size={18} color={colors.textTertiary} style={styles.chevron} />
      </RNView>
      <RNView style={{flexDirection:"row",alignItems:"center",gap:10,flexWrap:"wrap"}}>
        <Spark values={progress.weightTrend} />
        {d.trend && <Text style={[styles.trend, { color: colors.text }]}>{recent}</Text>}
      </RNView>
      <Text style={[styles.reason, { color: colors.textSecondary }]}>{d.reason}</Text>
      {!isLast && <RNView style={[styles.separator, { backgroundColor: colors.separator }]} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  exerciseRow: { paddingHorizontal: Spacing.lg, paddingVertical: Spacing.md },
  exerciseTop: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.md },
  exerciseNameBlock: { flex: 1 },
  exerciseName: { ...Typography.body, fontWeight: '600' },
  exerciseMeta: { ...Typography.footnote },
  statusLabel: { ...Typography.subhead, fontWeight: '600' },
  chevron: { marginTop: 1, marginLeft: -Spacing.xs },
  trend: { ...TextStyles.numericSmall, },
  reason: { ...Typography.footnote, marginTop: Spacing.xs },
  separator: { position: 'absolute', left: Spacing.lg, right: 0, bottom: 0, height: StyleSheet.hairlineWidth },
});
