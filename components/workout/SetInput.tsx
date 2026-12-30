import {PlateCalculator} from '../PlateCalculator';
import React, { useLayoutEffect, useState } from 'react';
import { StyleSheet, View, Pressable, TextInput, AccessibilityInfo } from 'react-native';
import { Text, useColors } from '@/components/Themed';
import { TextStyles } from '@/constants/Typography';
import { Spacing, Radius, Layout } from '@/constants/Spacing';
import { Ionicons } from '@expo/vector-icons';
import { WeightUnit, convertWeight } from '@/hooks/useSettings';
import type { SetData } from '@/types';
import { haptics } from '@/utils/haptics';
import { effortLabel } from '@/constants/Training';
import { EffortChips } from './EffortChips';

export type { SetData } from '@/types';

interface SetInputProps {
  showPlates?: boolean;
  current?: boolean;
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
  /** What the set column shows: its number among working sets, or "W" for a warm-up. */
  label?: string;
  /** Suggested values for an open set (an increase): shown and used for empty boxes instead of last time's. kg. */
  suggested?: { weight: number; reps: number };
  /** Long-press the set number to make it a warm-up or a working set again. */
  onToggleWarmup?: () => void;
  /** Rate the set's effort (shown while correcting a logged working set). */
  onSetEffort?: (rir: number | null) => void;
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
  showPlates,
  set,
  weightUnit,
  current = false,
  previousSet,
  onComplete,
  canEdit = false,
  editing = false,
  onStartEdit,
  onUpdate,
  onCancelEdit,
  label,
  suggested,
  onToggleWarmup,
  onSetEffort,
}: SetInputProps) {
  const colors = useColors();
  const shownLabel = label ?? String(set.setNumber);
  const warmup = !!set.isWarmup;
  // Spoken name: "Set 2" or "Warm-up set"
  const spokenSet = warmup ? 'Warm-up set' : `Set ${shownLabel}`;
  const [plates,setPlates]=useState(false);
  const [weight, setWeight] = useState('');
  const [reps, setReps] = useState('');
  const [missing, setMissing] = useState<Array<'weight' | 'reps'>>([]);

  // Typed text belongs to the unit it was typed in; clear it if the unit changes.
  // A set opened for correcting starts with its logged values instead (before paint, so the
  // editor never shows a frame of old text).
  useLayoutEffect(() => {
    setMissing([]);
    if (editing || (!set.completed && set.weight !== null && set.reps !== null)) {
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
  // A suggested increase takes last time's place (placeholders and empty boxes).
  const fallback = suggested ?? previousSet;
  const previousInUnit = fallback
    ? { weight: Math.round(convertWeight(fallback.weight, weightUnit) * 100) / 100, reps: fallback.reps }
    : undefined;
  const fallbackWord = suggested ? 'suggested' : 'last time';

  // VoiceOver: a "Mark as warm-up" action (on the whole row for a logged set, which VoiceOver
  // reads as one element; on the number for an open set)
  const warmupActions = onToggleWarmup ? [{ name: 'toggleWarmup', label: warmup ? 'Mark as working set' : 'Mark as warm-up' }] : undefined;
  const onWarmupAction = onToggleWarmup
    ? (e: { nativeEvent: { actionName: string } }) => {
        if (e.nativeEvent.actionName === 'toggleWarmup') onToggleWarmup();
      }
    : undefined;

  // The set number: long-press makes it a warm-up (or a working set again)
  const numberCell = (color: string, onPress?: () => void) => (
    <Pressable
      onPress={onPress}
      onLongPress={
        onToggleWarmup
          ? () => {
              haptics.selection();
              onToggleWarmup();
            }
          : undefined
      }
      delayLongPress={350}
      // The column is 28 pt wide: reach 44 pt without moving the layout
      hitSlop={{ top: 6, bottom: 6, left: 8, right: 8 }}
      // Dims only when the cell does something (a tap or the warm-up long press)
      style={({ pressed }) => [styles.numberCell, pressed && (onPress || onToggleWarmup) && { opacity: 0.5 }]}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={spokenSet}
      accessibilityHint={onToggleWarmup ? (warmup ? 'Long press to make it a working set' : 'Long press to mark as a warm-up') : undefined}
      accessibilityActions={warmupActions}
      onAccessibilityAction={onWarmupAction}
      testID={`set-number-${set.setNumber}`}
    >
      <Text maxFontSizeMultiplier={Layout.maxNumericFontScale} style={[styles.setNumber, { color }]}>
        {shownLabel}
      </Text>
    </Pressable>
  );

  const handleComplete = () => {
    // A correction has no "last time" fallback: an emptied box is an error, not last session's value
    const resolved = resolveSetValues(weight, reps, editing ? undefined : previousInUnit);
    if ('missing' in resolved) {
      setMissing(resolved.missing);
      haptics.warning();
      AccessibilityInfo.announceForAccessibility(
        `Enter ${resolved.missing.join(' and ')} for ${spokenSet.toLowerCase()}`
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
      // Logging a set is the most frequent action in the app: it changes instantly (the haptic
      // confirms it), and animation is kept for rare moments like a PR (DESIGN.md, Motion budget)
      <Pressable
        // No `disabled`: VoiceOver would read a set that's still saving as "dimmed"
        onPress={editable ? onStartEdit : undefined}
        style={({ pressed }) => [
          styles.row,
          styles.completedRow,
          { backgroundColor: warmup ? colors.fillTertiary : colors.success + (pressed && editable ? '20' : '0A') },
          warmup && pressed && editable && { backgroundColor: colors.fillSecondary },
        ]}
        accessibilityRole={editable ? 'button' : undefined}
        accessibilityLabel={`${spokenSet}: ${set.weight !== null ? shownWeight(set.weight, weightUnit) : '-'} ${weightUnit}, ${set.reps} reps${
          effortLabel(set.rir) ? `, ${effortLabel(set.rir)}` : ''
        }, logged`}
        accessibilityHint={editable ? 'Double tap to edit' : undefined}
        accessibilityActions={warmupActions}
        onAccessibilityAction={onWarmupAction}
        testID={`logged-set-${set.setNumber}`}
      >
        {/* Text-safe mint: Done Mint itself is only 1.8:1 on the mint wash */}
        {numberCell(warmup ? colors.textSecondary : colors.successText, editable ? onStartEdit : undefined)}
        <Text maxFontSizeMultiplier={Layout.maxNumericFontScale} style={[styles.value, { color: colors.textSecondary }]}>
          {set.weight !== null ? shownWeight(set.weight, weightUnit) : '-'}
        </Text>
        <View style={styles.repsCell}>
          <Text maxFontSizeMultiplier={Layout.maxNumericFontScale} style={[styles.repsValue, { color: colors.textSecondary }]}>
            {set.reps}
          </Text>
          {!warmup && effortLabel(set.rir) ? (
            <Text
              maxFontSizeMultiplier={Layout.maxNumericFontScale}
              style={[styles.effortTag, { color: colors.textSecondary }]}
              numberOfLines={1}
              testID={`effort-tag-${set.setNumber}`}
            >
              {effortLabel(set.rir)}
            </Text>
          ) : null}
        </View>
        <View style={styles.actionCol}>
          <View style={[styles.doneBadge, { backgroundColor: warmup ? colors.textTertiary : colors.success }]}>
            {/* Navy ink on mint (white on mint is under 2:1); white stays on the grey warm-up badge */}
            <Ionicons name="checkmark" size={16} color={warmup ? colors.textOnFill : colors.textOnLightFill} />
          </View>
        </View>
      </Pressable>
    );
  }

  // The box you see is 32 pt; the field you tap fills the row's full 44 pt around it
  const boxStyle = (field: 'weight' | 'reps') => [
    styles.inputBox,
    {
      backgroundColor: colors.inputBackground,
      borderColor: missing.includes(field) ? colors.error : current ? colors.tint : colors.inputBorder,
      borderWidth: missing.includes(field) ? 1.5 : StyleSheet.hairlineWidth,
    },
  ];

  return (
    <View>
    <View style={[styles.row, current && { backgroundColor: colors.tint + '0C' }, editing && [styles.completedRow, { backgroundColor: warmup ? colors.fillTertiary : colors.success + '14' }]]}>
      {numberCell(current ? colors.tint : colors.textSecondary)}
      <View style={styles.inputCol}>
        <View style={styles.inputTarget}>
          <View pointerEvents="none" style={boxStyle('weight')} testID={`set-weight-box-${set.setNumber}`} />
          <TextInput
            maxFontSizeMultiplier={Layout.maxNumericFontScale}
            style={[styles.input, { color: colors.text }]}
            value={weight}
            onChangeText={(t) => { setWeight(t); if (missing.length) setMissing(m => m.filter(f => f !== 'weight')); }}
            // While correcting, an empty box is an error, so don't suggest last time's value
            placeholder={previousInUnit && !editing ? String(previousInUnit.weight) : weightUnit}
            placeholderTextColor={colors.textTertiary}
            keyboardType="decimal-pad"
            selectTextOnFocus
            accessibilityLabel={`${spokenSet} weight in ${weightUnit}${previousInUnit && !editing ? `, ${fallbackWord} ${previousInUnit.weight}` : ''}`}
          />
        </View>
      </View>
      <View style={styles.inputCol}>
        <View style={styles.inputTarget}>
          <View pointerEvents="none" style={boxStyle('reps')} testID={`set-reps-box-${set.setNumber}`} />
          <TextInput
            maxFontSizeMultiplier={Layout.maxNumericFontScale}
            style={[styles.input, { color: colors.text }]}
            value={reps}
            onChangeText={(t) => { setReps(t); if (missing.length) setMissing(m => m.filter(f => f !== 'reps')); }}
            placeholder={previousInUnit && !editing ? String(previousInUnit.reps) : 'reps'}
            placeholderTextColor={colors.textTertiary}
            keyboardType="number-pad"
            selectTextOnFocus
            accessibilityLabel={`${spokenSet} reps${previousInUnit && !editing ? `, ${fallbackWord} ${previousInUnit.reps}` : ''}`}
          />
        </View>
      </View>
      <Pressable
        onPress={handleComplete}
        style={({ pressed }) => [styles.actionCol, pressed && { opacity: 0.7 }]}
        accessibilityRole="button"
        accessibilityLabel={editing ? `Save ${spokenSet.toLowerCase()}` : `Log ${spokenSet.toLowerCase()}`}
        accessibilityHint={!editing && previousInUnit ? (suggested ? 'Empty fields use the suggested values' : 'Empty fields use last time’s values') : undefined}
        testID={editing ? `save-set-${set.setNumber}` : `log-set-${set.setNumber}`}
      >
        {({ pressed }) =>
          editing ? (
            <View style={[styles.logButton, { backgroundColor: colors.success, borderColor: colors.success, opacity: pressed ? 0.6 : 1 }]}>
              <Ionicons name="checkmark" size={18} color={colors.textOnLightFill} />
            </View>
          ) : (
            <View style={[styles.logButton, { backgroundColor: colors.fillTertiary, borderColor: colors.separatorOpaque, opacity: pressed ? 0.6 : 1 }]}>
              <Ionicons name="checkmark" size={18} color={colors.text} />
            </View>
          )
        }
      </Pressable>
    </View>
    {showPlates&&<Pressable accessibilityRole="button" accessibilityLabel={'Plate calculator for '+spokenSet} onPress={()=>setPlates(true)}
      style={{minHeight:44,flexDirection:'row',gap:6,alignItems:'center',justifyContent:'center'}}>
      <Ionicons name="calculator-outline" color={colors.tint} size={17}/><Text style={{color:colors.tint}}>Plate calculator</Text>
    </Pressable>}
    {plates&&<PlateCalculator initial={weight||String(previousInUnit?.weight??'')} unit={weightUnit} close={()=>setPlates(false)} apply={value=>{setWeight(value);setMissing(m=>m.filter(k=>k!=='weight'))}}/>}
    {editing && !warmup && onSetEffort ? (
      <View style={styles.editEffort}>
        <EffortChips value={set.rir ?? null} onChange={onSetEffort} setLabel={spokenSet.toLowerCase()} />
      </View>
    ) : null}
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
  numberCell: {
    width: Layout.setNumberColumn,
    minHeight: BOX_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
  },
  setNumber: {
    ...TextStyles.setNumber,
    textAlign: 'center',
  },
  repsCell: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  repsValue: {
    ...TextStyles.numericMedium,
  },
  effortTag: {
    ...TextStyles.statLabel,
    textTransform: 'none',
    letterSpacing: 0,
  },
  editEffort: {
    paddingHorizontal: Spacing.xs,
    paddingBottom: Spacing.xs,
  },
  // Each box sits centred in a flexible column, so it lines up under the KG / REPS headers.
  // The column reaches into the row's padding so the field is a full 44 pt tall to tap
  inputCol: {
    flex: 1,
    alignItems: 'center',
    height: 44,
    marginVertical: -ROW_PADDING,
  },
  // Compact, but grows with its column (up to 104 pt) so "1000.5" fits at large text sizes
  inputTarget: {
    width: '100%',
    maxWidth: 104,
    height: 44,
  },
  // The 32 pt box drawn behind the field
  inputBox: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: ROW_PADDING,
    bottom: ROW_PADDING,
    borderRadius: Radius.small,
  },
  input: {
    height: 44,
    textAlign: 'center',
    ...TextStyles.numericInput,
    lineHeight: undefined,
    paddingVertical: 0,
    paddingHorizontal: Spacing.xxs,
  },
  value: {
    flex: 1,
    textAlign: 'center',
    ...TextStyles.numericMedium,
  },
  // A full 44 pt square: it reaches into the row's padding so the layout doesn't move
  // (hitSlop wouldn't work here, SwipeableRow clips it)
  actionCol: {
    width: 44,
    height: 44,
    marginVertical: -ROW_PADDING,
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
