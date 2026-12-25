import { REST_OPTIONS } from '@/constants/Training';
import { Chip } from '@/components/ui/Chip';
import React, { useEffect, useState } from 'react';
import { Modal, ScrollView, StyleSheet, View } from 'react-native';
import { Text, useColors } from '@/components/Themed';
import { SheetHeader } from '@/components/ui/SheetHeader';
import { Stepper } from '@/components/ui/Stepper';
import { Typography, TextStyles } from '@/constants/Typography';
import { Spacing, Radius } from '@/constants/Spacing';
import {
  DEFAULT_TARGETS,
  TARGET_LIMITS,
  formatTargets,
  validateTargets,
  type TemplateTargets,
} from '@/utils/templateTargets';

type Targets = { restSeconds?: number | null; targetSets: number; targetRepMin: number; targetRepMax: number };

interface TargetsSheetProps {
  visible: boolean;
  exerciseName: string;
  /** Current targets; null fields start from the defaults. */
  initial: TemplateTargets;
  onCancel: () => void;
  onDone: (targets: Targets) => void;
}

const fill = (t: TemplateTargets): Targets => ({
  ...(t.restSeconds != null ? { restSeconds: t.restSeconds } : {}),
  targetSets: t.targetSets ?? DEFAULT_TARGETS.targetSets,
  targetRepMin: t.targetRepMin ?? t.targetRepMax ?? DEFAULT_TARGETS.targetRepMin,
  targetRepMax: t.targetRepMax ?? t.targetRepMin ?? DEFAULT_TARGETS.targetRepMax,
});

/** Sets and rep range for one exercise in a template. */
export function TargetsSheet({ visible, exerciseName, initial, onCancel, onDone }: TargetsSheetProps) {
  const colors = useColors();
  const [targets, setTargets] = useState<Targets>(() => fill(initial));

  // Start from the exercise's current targets each time the sheet opens
  useEffect(() => {
    if (visible) setTargets(fill(initial));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const error = validateTargets(targets);

  // Keep min ≤ max as either one moves, so the form can't become invalid
  const setMin = (v: number) => setTargets(t => ({ ...t, targetRepMin: v, targetRepMax: Math.max(v, t.targetRepMax) }));
  const setMax = (v: number) => setTargets(t => ({ ...t, targetRepMax: v, targetRepMin: Math.min(v, t.targetRepMin) }));

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onCancel}>
      <View style={[styles.container, { backgroundColor: colors.groupedBackground }]}>
        <SheetHeader
          title="Targets"
          left={{ label: 'Cancel', onPress: onCancel }}
          right={{ label: 'Done', emphasis: true, disabled: !!error, onPress: () => !error && onDone(targets) }}
        />
        <ScrollView contentContainerStyle={styles.content}>
          <Text style={[styles.exercise, { color: colors.text }]} numberOfLines={2}>
            {exerciseName}
          </Text>
          <Text style={[styles.summary, { color: colors.textSecondary }]}>{formatTargets(targets)}</Text>

          <View style={styles.choices}>
            {[[3, 8, 12], [4, 6, 8], [5, 5, 5]].map(([sets, low, high]) => (
              <Chip key={sets} label={sets + ' × ' + low + (high !== low ? '–' + high : '')}
                selected={targets.targetSets === sets && targets.targetRepMin === low && targets.targetRepMax === high}
                onPress={() => setTargets(t => ({ ...t, targetSets: sets, targetRepMin: low, targetRepMax: high }))} />
            ))}
          </View>
          <View style={[styles.group, { backgroundColor: colors.card, borderColor: colors.separator }]}>
            <Stepper
              label="Sets"
              unit="sets"
              value={targets.targetSets}
              min={TARGET_LIMITS.setsMin}
              max={TARGET_LIMITS.setsMax}
              onChange={v => setTargets(t => ({ ...t, targetSets: v }))}
            />
            <View style={[styles.separator, { backgroundColor: colors.separator }]} />
            <Stepper
              label="Min reps"
              unit="reps"
              value={targets.targetRepMin}
              min={TARGET_LIMITS.repsMin}
              max={TARGET_LIMITS.repsMax}
              onChange={setMin}
            />
            <View style={[styles.separator, { backgroundColor: colors.separator }]} />
            <Stepper
              label="Max reps"
              unit="reps"
              value={targets.targetRepMax}
              min={TARGET_LIMITS.repsMin}
              max={TARGET_LIMITS.repsMax}
              onChange={setMax}
            />
          </View>

          <Text style={[Typography.headline, { marginTop: Spacing.lg }]}>Rest between sets</Text>
          <View style={styles.choices}>
            {[null, ...REST_OPTIONS].map(seconds => (
              <Chip key={seconds ?? 'default'} label={seconds ? seconds + 's' : 'Default'}
                selected={(targets.restSeconds ?? null) === seconds}
                onPress={() => setTargets(t => ({ ...t, restSeconds: seconds }))} />
            ))}
          </View>
          <Text style={[styles.footnote, { color: colors.textSecondary }]}>
            Rest applies to this workout only. Default uses your exercise or app preference.{' '}
            A workout opens with this many sets. When every set reaches the max reps, Insights marks the exercise
            ready to increase.
          </Text>
          {error ? <Text style={[styles.footnote, { color: colors.error }]}>{error}</Text> : null}
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.xs, marginVertical: Spacing.md },
  container: {
    flex: 1,
  },
  content: {
    padding: Spacing.lg,
    paddingTop: Spacing.xl,
  },
  exercise: {
    ...Typography.headline,
  },
  summary: {
    ...TextStyles.numericSmall,
    marginTop: Spacing.xs,
    marginBottom: Spacing.xl,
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
  footnote: {
    ...Typography.footnote,
    marginTop: Spacing.md,
    marginHorizontal: Spacing.xs,
  },
});

export default TargetsSheet;
