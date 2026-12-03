import React, { useLayoutEffect, useState } from 'react';
import { StyleSheet, View, Pressable, TextInput, AccessibilityInfo } from 'react-native';
import { Text, useColors } from '@/components/Themed';
import { TextStyles } from '@/constants/Typography';
import { Spacing, Radius, Layout } from '@/constants/Spacing';
import { Ionicons } from '@expo/vector-icons';
import { WeightUnit, convertWeight } from '@/hooks/useSettings';
import type { SetData } from '@/types';
import { haptics } from '@/utils/haptics';
import Animated, { FadeIn, ZoomIn } from 'react-native-reanimated';

export type { SetData } from '@/types';

interface SetInputProps {
  set: SetData;
  weightUnit: WeightUnit;
  /** The matching set from the last session, weight in kg. */
  previousSet?: { weight: number; reps: number };
  onComplete: (reps: number, weight: number) => void;
  /** A logged set can be corrected: tapping it calls onStartEdit (not while it's still saving). */
  canEdit?: boolean;
  /** This logged set is open for correcting. */
  editing?: boolean;
  onStartEdit?: () => void;
  /** Save a correction, weight in the display unit; null when the weight wasn't changed (keep the stored kg). */
  onUpdate?: (reps: number, weight: number | null) => void;
  /** Close the editor without saving (nothing changed). */
  onCancelEdit?: () => void;
}

const MAX_WEIGHT = 1000;
const MAX_REPS = 999;
const BOX_HEIGHT = 32;
/** Rows are 44 pt tall (the tap minimum) around 32 pt boxes. hitSlop can't do this: SwipeableRow clips it. */
const ROW_PADDING = (44 - BOX_HEIGHT) / 2;

/** Resolve what will be logged: typed values win, otherwise last session's values. */
export function resolveSetValues(
  weightText: string,
  repsText: string,
  previous: { weight: number; reps: number } | undefined
): { weight: number; reps: number } | { missing: Array<'weight' | 'reps'> } {
  const w = weightText.trim();
  const r = repsText.trim();
  // Strict formats: "82.5" / "82,5" for weight, whole numbers for reps
  const weight = w !== '' ? (/^\d{1,4}([.,]\d{1,2})?$/.test(w) ? parseFloat(w.replace(',', '.')) : NaN) : previous?.weight;
  const reps = r !== '' ? (/^\d{1,3}$/.test(r) ? parseInt(r, 10) : NaN) : previous?.reps;
  const missing: Array<'weight' | 'reps'> = [];
  if (weight === undefined || !Number.isFinite(weight) || weight < 0 || weight > MAX_WEIGHT) missing.push('weight');
  if (reps === undefined || !Number.isInteger(reps) || reps <= 0 || reps > MAX_REPS) missing.push('reps');
  if (missing.length > 0) return { missing };
  return { weight: weight as number, reps: reps as number };
}

/**
 * A logged weight in the display unit, as it appears in the box. Rounded to 2 decimals: a weight
 * logged in lbs is stored to 3 decimals of kg (180 lbs = 81.647 kg), which the box wouldn't accept.
 */
export function shownWeight(kg: number | null, unit: WeightUnit): string {
  return kg === null ? '' : String(Math.round(convertWeight(kg, unit) * 100) / 100);
}

export function SetInput({
  set,
  weightUnit,
  previousSet,
  onComplete,
  canEdit = false,
  editing = false,
  onStartEdit,
  onUpdate,
  onCancelEdit,
}: SetInputProps) {
  const colors = useColors();
  const [weight, setWeight] = useState('');
  const [reps, setReps] = useState('');
  const [missing, setMissing] = useState<Array<'weight' | 'reps'>>([]);

  // Typed text belongs to the unit it was typed in; clear it if the unit changes.
  // A set opened for correcting starts with its logged values instead (before paint, so the
  // editor never shows a frame of old text).
  useLayoutEffect(() => {
    setMissing([]);
    if (editing) {
      setWeight(shownWeight(set.weight, weightUnit));
      setReps(set.reps === null ? '' : String(set.reps));
    } else {
      setWeight('');
      if (set.completed) setReps('');
    }
    // Only when the editor opens or closes, or the unit changes; not on every keystroke
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing, weightUnit]);

  // Previous weight shown in the display unit; logged values are in the display unit too.
  const previousInUnit = previousSet
    ? { weight: convertWeight(previousSet.weight, weightUnit), reps: previousSet.reps }
    : undefined;

  const handleComplete = () => {
    // A correction has no "last time" fallback: an emptied box is an error, not last session's value
    const resolved = resolveSetValues(weight, reps, editing ? undefined : previousInUnit);
    if ('missing' in resolved) {
      setMissing(resolved.missing);
      haptics.warning();
      AccessibilityInfo.announceForAccessibility(
        `Enter ${resolved.missing.join(' and ')} for set ${set.setNumber}`
      );
      return;
    }
    setMissing([]);
    if (editing) {
      // Compared in the display unit: if the weight box wasn't changed, the stored kg value is
      // kept exactly (a pound value converted back would come out slightly different)
      const weightChanged = String(resolved.weight) !== shownWeight(set.weight, weightUnit);
      if (!weightChanged && resolved.reps === set.reps) onCancelEdit?.();
      else onUpdate?.(resolved.reps, weightChanged ? resolved.weight : null);
      return;
    }
    onComplete(resolved.reps, resolved.weight);
  };

  if (set.completed && !editing) {
    const editable = canEdit && !!onStartEdit;
    return (
      <Animated.View entering={FadeIn.duration(200)}>
        <Pressable
          // No `disabled`: VoiceOver would read a set that's still saving as "dimmed"
          onPress={editable ? onStartEdit : undefined}
          style={({ pressed }) => [
            styles.row,
            styles.completedRow,
            { backgroundColor: colors.success + (pressed && editable ? '26' : '14') },
          ]}
          accessibilityRole={editable ? 'button' : undefined}
          accessibilityLabel={`Set ${set.setNumber}: ${set.weight !== null ? shownWeight(set.weight, weightUnit) : '-'} ${weightUnit}, ${set.reps} reps, logged`}
          accessibilityHint={editable ? 'Double tap to edit' : undefined}
          testID={`logged-set-${set.setNumber}`}
        >
          <Text maxFontSizeMultiplier={Layout.maxNumericFontScale} style={[styles.setNumber, { color: colors.success }]}>{set.setNumber}</Text>
          <Text maxFontSizeMultiplier={Layout.maxNumericFontScale} style={[styles.value, { color: colors.text }]}>
            {set.weight !== null ? shownWeight(set.weight, weightUnit) : '-'}
          </Text>
          <Text maxFontSizeMultiplier={Layout.maxNumericFontScale} style={[styles.value, { color: colors.text }]}>{set.reps}</Text>
          <View style={styles.actionCol}>
            <Animated.View entering={ZoomIn.springify().damping(12)} style={[styles.doneBadge, { backgroundColor: colors.success }]}>
              <Ionicons name="checkmark" size={16} color="#FFFFFF" />
            </Animated.View>
          </View>
        </Pressable>
      </Animated.View>
    );
  }

  const inputStyle = (field: 'weight' | 'reps') => [
    styles.input,
    {
      backgroundColor: colors.inputBackground,
      color: colors.text,
      borderColor: missing.includes(field) ? colors.error : colors.inputBorder,
      borderWidth: missing.includes(field) ? 1.5 : StyleSheet.hairlineWidth,
    },
  ];

  return (
    <View style={[styles.row, editing && [styles.completedRow, { backgroundColor: colors.success + '14' }]]}>
      <Text maxFontSizeMultiplier={Layout.maxNumericFontScale} style={[styles.setNumber, { color: colors.textSecondary }]}>{set.setNumber}</Text>
      <View style={styles.inputCol}>
        <TextInput
          maxFontSizeMultiplier={Layout.maxNumericFontScale}
          style={inputStyle('weight')}
          value={weight}
          onChangeText={(t) => { setWeight(t); if (missing.length) setMissing(m => m.filter(f => f !== 'weight')); }}
          // While correcting, an empty box is an error, so don't suggest last time's value
          placeholder={previousInUnit && !editing ? String(previousInUnit.weight) : weightUnit}
          placeholderTextColor={colors.textTertiary}
          keyboardType="decimal-pad"
          selectTextOnFocus
          accessibilityLabel={`Set ${set.setNumber} weight in ${weightUnit}${previousInUnit ? `, last time ${previousInUnit.weight}` : ''}`}
        />
      </View>
      <View style={styles.inputCol}>
        <TextInput
          maxFontSizeMultiplier={Layout.maxNumericFontScale}
          style={inputStyle('reps')}
          value={reps}
          onChangeText={(t) => { setReps(t); if (missing.length) setMissing(m => m.filter(f => f !== 'reps')); }}
          placeholder={previousInUnit && !editing ? String(previousInUnit.reps) : 'reps'}
          placeholderTextColor={colors.textTertiary}
          keyboardType="number-pad"
          selectTextOnFocus
          accessibilityLabel={`Set ${set.setNumber} reps${previousInUnit ? `, last time ${previousInUnit.reps}` : ''}`}
        />
      </View>
      <Pressable
        onPress={handleComplete}
        style={styles.actionCol}
        accessibilityRole="button"
        accessibilityLabel={editing ? `Save set ${set.setNumber}` : `Log set ${set.setNumber}`}
        accessibilityHint={!editing && previousInUnit ? 'Empty fields use last time’s values' : undefined}
        testID={editing ? `save-set-${set.setNumber}` : `log-set-${set.setNumber}`}
      >
        {({ pressed }) =>
          editing ? (
            <View style={[styles.logButton, { backgroundColor: colors.success, borderColor: colors.success, opacity: pressed ? 0.6 : 1 }]}>
              <Ionicons name="checkmark" size={18} color="#FFFFFF" />
            </View>
          ) : (
            <View style={[styles.logButton, { backgroundColor: colors.fillTertiary, borderColor: colors.separatorOpaque, opacity: pressed ? 0.6 : 1 }]}>
              <Ionicons name="checkmark" size={18} color={colors.text} />
            </View>
          )
        }
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingVertical: ROW_PADDING,
    paddingHorizontal: Spacing.xs,
  },
  completedRow: {
    borderRadius: Radius.medium,
    minHeight: 44,
  },
  setNumber: {
    ...TextStyles.setNumber,
    width: Layout.setNumberColumn,
    textAlign: 'center',
  },
  // Each box sits centred in a flexible column, so it lines up under the KG / REPS headers
  inputCol: {
    flex: 1,
    alignItems: 'center',
  },
  // Compact, but grows with its column (up to 88 pt) so "1000.5" fits at large text sizes
  input: {
    width: '100%',
    maxWidth: 88,
    height: BOX_HEIGHT,
    borderRadius: Radius.small,
    textAlign: 'center',
    ...TextStyles.numericMedium,
    fontSize: 17,
    lineHeight: undefined,
    paddingVertical: 0,
    paddingHorizontal: Spacing.xxs,
  },
  value: {
    flex: 1,
    textAlign: 'center',
    ...TextStyles.numericMedium,
    fontSize: 17,
    lineHeight: 22,
  },
  actionCol: {
    width: 44,
    height: BOX_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  doneBadge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

export default SetInput;
