import React, { useState } from 'react';
import { View, Text, TextInput, Pressable, StyleSheet, ScrollView, ActivityIndicator } from 'react-native';
import { useColors } from '@/components/Themed';
import { Typography } from '@/constants/Typography';
import { Spacing, Radius, Layout } from '@/constants/Spacing';

type Targets = { calories: number; protein: number; carbs: number; fat: number };

interface MacroTargetsFormProps {
  currentTargets: Targets;
  onSave: (targets: Targets) => void;
  onCancel: () => void;
  /** A save in progress: Save shows a spinner and can't be tapped again. */
  saving?: boolean;
}

/** The most each target can be (values are clamped to 0 and this). */
const MAX: Record<keyof Targets, number> = { calories: 25000, protein: 2000, carbs: 2000, fat: 1000 };

// Spoken labels start with the visible words, so Voice Control's "tap Calories" works too
const FIELDS: { key: keyof Targets; label: string; spoken: string }[] = [
  { key: 'calories', label: 'Calories', spoken: 'Calories target, in kilocalories' },
  { key: 'protein', label: 'Protein', spoken: 'Protein target, in grams' },
  { key: 'carbs', label: 'Carbs', spoken: 'Carbs target, in grams' },
  { key: 'fat', label: 'Fat', spoken: 'Fat target, in grams' },
];

export function MacroTargetsForm({ currentTargets, onSave, onCancel, saving = false }: MacroTargetsFormProps) {
  const colors = useColors();
  const [values, setValues] = useState<Record<keyof Targets, string>>({
    calories: currentTargets.calories.toString(),
    protein: currentTargets.protein.toString(),
    carbs: currentTargets.carbs.toString(),
    fat: currentTargets.fat.toString(),
  });

  const handleSave = () => {
    if (saving) return;
    // The success haptic waits for the screen to confirm the save
    const clamp = (key: keyof Targets) => Math.min(MAX[key], Math.max(0, Number(values[key]) || 0));
    onSave({ calories: clamp('calories'), protein: clamp('protein'), carbs: clamp('carbs'), fat: clamp('fat') });
  };

  const inputStyle = [
    styles.input,
    { backgroundColor: colors.inputBackground, color: colors.text, borderColor: colors.separator },
  ];

  return (
    // Scrolls and moves clear of the keyboard: the number pad has no Return key, so Save must
    // never end up underneath it. A drag down dismisses the keyboard
    <ScrollView
      contentContainerStyle={styles.container}
      automaticallyAdjustKeyboardInsets
      keyboardDismissMode="interactive"
      keyboardShouldPersistTaps="handled"
    >
      <Text style={[styles.title, { color: colors.text }]} accessibilityRole="header">
        Daily Macro Targets
      </Text>

      {FIELDS.map(field => (
        <View key={field.key} style={styles.targetRow}>
          {/* The visible label is for sight; VoiceOver hears the field's own label */}
          <Text style={[styles.label, { color: colors.textSecondary }]} importantForAccessibility="no" accessibilityElementsHidden>
            {field.label}
          </Text>
          <TextInput
            style={inputStyle}
            value={values[field.key]}
            onChangeText={t => setValues(v => ({ ...v, [field.key]: t }))}
            keyboardType="numeric"
            placeholderTextColor={colors.inputPlaceholder}
            accessibilityLabel={field.spoken}
            selectTextOnFocus
          />
          <Text style={[styles.unit, { color: colors.textSecondary }]}>{field.key === 'calories' ? 'kcal' : 'g'}</Text>
        </View>
      ))}

      <View style={styles.actions}>
        <Pressable
          onPress={onCancel}
          disabled={saving}
          style={({ pressed }) => [styles.button, { backgroundColor: colors.buttonSecondary }, pressed && { opacity: 0.7 }, saving && { opacity: 0.5 }]}
          accessibilityRole="button"
          accessibilityState={{ disabled: saving }}
        >
          <Text style={[styles.buttonText, { color: colors.buttonSecondaryText }]}>Cancel</Text>
        </Pressable>
        <Pressable
          onPress={handleSave}
          disabled={saving}
          style={({ pressed }) => [styles.button, { backgroundColor: colors.buttonPrimary }, pressed && { opacity: 0.7 }]}
          accessibilityRole="button"
          accessibilityLabel="Save Targets"
          accessibilityState={{ disabled: saving, busy: saving }}
        >
          {saving ? (
            <ActivityIndicator color={colors.buttonPrimaryText} />
          ) : (
            <Text style={[styles.buttonText, { color: colors.buttonPrimaryText }]}>Save Targets</Text>
          )}
        </Pressable>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: Spacing.lg,
  },
  title: {
    ...Typography.title2,
    marginBottom: Spacing.lg,
  },
  targetRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, marginBottom: Spacing.md },
  unit: { ...Typography.subhead, minWidth: 44 },
  label: {
    flex: 1,
    ...Typography.subhead,
    fontWeight: '500',
    marginBottom: Spacing.xs,
  },
  input: {
    ...Typography.body,
    borderWidth: 1,
    borderRadius: Radius.medium,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.md,
    flex: 1,
    textAlign: 'right',
    fontVariant: ['tabular-nums'],
    minHeight: Layout.inputHeight,
  },
  actions: {
    flexDirection: 'row',
    gap: Spacing.md,
    marginTop: Spacing.sm,
  },
  button: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.md,
    borderRadius: Radius.medium,
    minHeight: Layout.buttonHeight,
  },
  buttonText: {
    ...Typography.headline,
  },
});
