import React, { forwardRef } from 'react';
import { StyleSheet, ScrollView, View, Pressable, Keyboard, TextInput } from 'react-native';
import { Text, useColors } from '@/components/Themed';
import { Input } from '@/components/ui/Input';
import { Chip } from '@/components/ui/Chip';
import { Typography, TextStyles } from '@/constants/Typography';
import { Spacing } from '@/constants/Spacing';
import { EQUIPMENT_LABELS, MUSCLE_LABELS } from '@/constants/Labels';
import { MAX_EXERCISE_NAME, equipmentLabel, type ExerciseLike } from '@/utils/customExercise';

export type ExistingNotice =
  /** Name and the picked equipment both match: creating is blocked. */
  | { kind: 'duplicate'; match: ExerciseLike }
  /** Name matches, equipment not picked yet: point at what's there. */
  | { kind: 'exists'; matches: ExerciseLike[] }
  | null;

interface CreateExerciseFormProps {
  name: string;
  primaryMuscle: string | null;
  equipment: string | null;
  notice: ExistingNotice;
  onChangeName: (name: string) => void;
  onChangeMuscle: (muscle: string) => void;
  onChangeEquipment: (equipment: string) => void;
  onUseExisting: (exercise: ExerciseLike) => void;
  /** Why the last create was refused (a rule on the name), shown under the name field. */
  nameError?: string | null;
}

const MAX_LISTED = 3;

/** The NAME / MUSCLE / EQUIPMENT form shown when creating your own exercise. */
export const CreateExerciseForm = forwardRef<TextInput, CreateExerciseFormProps>(function CreateExerciseForm(
  { name, primaryMuscle, equipment, notice, onChangeName, onChangeMuscle, onChangeEquipment, onUseExisting, nameError },
  nameRef
) {
  const colors = useColors();
  const atLimit = name.length >= MAX_EXERCISE_NAME;

  const useItLink = (exercise: ExerciseLike, label: string) => (
    <Pressable
      key={exercise.id}
      onPress={() => onUseExisting(exercise)}
      hitSlop={{ top: 12, bottom: 12, left: 8, right: 8 }}
      accessibilityRole="button"
      accessibilityLabel={`Use ${exercise.name}, ${equipmentLabel(exercise.equipment)}`}
      style={({ pressed }) => [styles.noticeRow, pressed && { opacity: 0.5 }]}
    >
      <Text style={[styles.noticeText, { color: colors.textSecondary }]}>
        {label}{' '}
        <Text style={[styles.useIt, { color: colors.tint }]}>Use it</Text>
      </Text>
    </Pressable>
  );

  const pick = (fn: (key: string) => void, key: string) => {
    Keyboard.dismiss();
    fn(key);
  };

  return (
    <ScrollView
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
    >
      <Text style={[Typography.footnote, { color: colors.textSecondary }]} accessibilityLiveRegion="polite">
        {!name.trim() ? 'Enter a name to start.' : !primaryMuscle ? 'Choose the main muscle trained.' :
          !equipment ? 'Choose the equipment used.' : notice?.kind === 'duplicate' ?
            'Choose different equipment or use the saved exercise.' :
            'Create adds this exercise to your library and selects it.'}
      </Text>
      <View style={styles.group}>
        <Text style={[styles.groupLabel, { color: colors.textSecondary }]} accessibilityRole="header">
          Name
        </Text>
        <Input
          ref={nameRef}
          value={name}
          onChangeText={onChangeName}
          placeholder="e.g. Landmine Press"
          autoCapitalize="words"
          autoCorrect={false}
          returnKeyType="done"
          blurOnSubmit
          maxLength={MAX_EXERCISE_NAME}
          containerStyle={styles.inputContainer}
          accessibilityLabel="Exercise name"
          error={nameError ?? undefined}
        />
        {notice?.kind === 'duplicate'
          ? useItLink(notice.match, `You already have ${notice.match.name} (${equipmentLabel(notice.match.equipment)}).`)
          : null}
        {notice?.kind === 'exists'
          ? notice.matches
              .slice(0, MAX_LISTED)
              .map(m => useItLink(m, `${m.name} (${equipmentLabel(m.equipment)}) already exists.`))
          : null}
        {atLimit ? (
          <Text style={[styles.noticeText, styles.noticeRow, { color: colors.textTertiary }]}>
            Names can be up to {MAX_EXERCISE_NAME} characters.
          </Text>
        ) : null}
      </View>

      <View style={styles.group}>
        <Text style={[styles.groupLabel, { color: colors.textSecondary }]} accessibilityRole="header">
          Muscle
        </Text>
        <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel="Muscle">
          {Object.entries(MUSCLE_LABELS).map(([key, label]) => (
            <Chip key={key} label={label} selected={primaryMuscle === key} onPress={() => pick(onChangeMuscle, key)} />
          ))}
        </View>
      </View>

      <View style={styles.group}>
        <Text style={[styles.groupLabel, { color: colors.textSecondary }]} accessibilityRole="header">
          Equipment
        </Text>
        <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel="Equipment">
          {Object.entries(EQUIPMENT_LABELS).map(([key, label]) => (
            <Chip key={key} label={label} selected={equipment === key} onPress={() => pick(onChangeEquipment, key)} />
          ))}
        </View>
      </View>
    </ScrollView>
  );
});

const styles = StyleSheet.create({
  content: {
    padding: Spacing.lg,
    paddingTop: Spacing.xl,
    paddingBottom: Spacing.section,
    gap: Spacing.xxl,
  },
  group: {
    gap: Spacing.sm,
  },
  groupLabel: {
    ...TextStyles.statLabel,
  },
  inputContainer: {
    marginBottom: 0,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  noticeRow: {
    paddingVertical: Spacing.xxs,
  },
  noticeText: {
    ...Typography.footnote,
  },
  useIt: {
    ...Typography.footnote,
    fontWeight: '600',
  },
});

export default CreateExerciseForm;
