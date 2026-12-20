import React, { useRef, useState } from 'react';
import { View, Text, TextInput, Image, Pressable, StyleSheet, KeyboardAvoidingView, Platform, ScrollView, AccessibilityInfo } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useColors } from '@/components/Themed';
import { Typography } from '@/constants/Typography';
import { SheetHeader } from '@/components/ui/SheetHeader';
import { Spacing, Radius, Layout } from '@/constants/Spacing';
import { haptics } from '@/utils/haptics';
import { pickMealPhoto, saveMealPhoto, getMealPhotoUri, deleteMealPhoto } from '@/utils/mealImage';
import { FoodSearchModal } from './FoodSearchModal';
import type { MealLog } from '@/db/schema';
import type { EstimatedMacros } from '@/utils/foodSearch';

export type MealFormData = {
  name: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  photoFilename?: string | null;
};

interface MealFormProps {
  onSubmit: (data: MealFormData, recent?: boolean) => void;
  recentMeals?: MealLog[];
  duplicating?: boolean;
  dateLabel?: string;
  onCancel: () => void;
  initialValues?: Partial<MealFormData>;
  loading?: boolean;
}

export function MealForm({ onSubmit, onCancel, initialValues, loading, recentMeals = [], duplicating, dateLabel }: MealFormProps) {
  const colors = useColors();
  const caloriesRef = useRef<TextInput>(null);
  const [name, setName] = useState(initialValues?.name ?? '');
  const [calories, setCalories] = useState(initialValues?.calories?.toString() ?? '');
  const [protein, setProtein] = useState(initialValues?.protein?.toString() ?? '');
  const [carbs, setCarbs] = useState(initialValues?.carbs?.toString() ?? '');
  const [fat, setFat] = useState(initialValues?.fat?.toString() ?? '');
  const [photoFilename, setPhotoFilename] = useState<string | null>(initialValues?.photoFilename ?? null);
  const [newlySavedPhotos, setNewlySavedPhotos] = useState<string[]>([]);
  // Shown under the field it's about, not at the top of the form
  const [error, setError] = useState<{ field: 'name' | 'calories'; message: string } | null>(null);
  const [foodSearchVisible, setFoodSearchVisible] = useState(false);

  // VoiceOver doesn't read live regions, so say the error out loud as well as showing it
  const fail = (field: 'name' | 'calories', message: string) => {
    setError({ field, message });
    AccessibilityInfo.announceForAccessibility(message);
    haptics.tap();
  };

  const handleSubmit = () => {
    const trimmedName = name.trim();
    if (!trimmedName) {
      fail('name', 'Give the meal a name');
      return;
    }
    const clamp = (v: string, max: number) => Math.min(max, Math.max(0, Number(v) || 0));
    const cal = clamp(calories, 25000);
    if (cal === 0) {
      fail('calories', 'Enter the calories');
      return;
    }
    const prot = clamp(protein, 2000);
    const carb = clamp(carbs, 2000);
    const f = clamp(fat, 1000);

    // The success haptic waits for the screen to confirm the save
    onSubmit({
      name: trimmedName,
      calories: cal,
      protein: prot,
      carbs: carb,
      fat: f,
      photoFilename,
    });
  };

  const handlePickPhoto = async () => {
    const uri = await pickMealPhoto();
    if (uri) {
      const filename = await saveMealPhoto(uri);
      setPhotoFilename(filename);
      setNewlySavedPhotos(prev => [...prev, filename]);
    }
  };

  const handleCancel = async () => {
    // Clean up any newly saved photos that won't be submitted
    const keepPhoto = photoFilename;
    for (const photo of newlySavedPhotos) {
      if (photo !== keepPhoto) {
        await deleteMealPhoto(photo).catch(() => {});
      }
    }
    // Also delete the current photo if it's new (not the original)
    if (keepPhoto && newlySavedPhotos.includes(keepPhoto) && keepPhoto !== initialValues?.photoFilename) {
      await deleteMealPhoto(keepPhoto).catch(() => {});
    }
    onCancel();
  };

  const handleFoodSelected = (macros: EstimatedMacros) => {
    setName(macros.name);
    setCalories(String(macros.calories));
    setProtein(String(macros.protein));
    setCarbs(String(macros.carbs));
    setFat(String(macros.fat));
    setError(null);
  };

  const inputStyle = [
    styles.input,
    { backgroundColor: colors.inputBackground, color: colors.text, borderColor: colors.separator },
  ];
  const errorBorder = { borderColor: colors.error };

  // A label above each input, and its error (if any) under it
  const field = (label: string, input: React.ReactNode, key?: 'name' | 'calories', flex = false) => (
    <View style={[styles.field, flex && styles.macroInput]}>
      {/* The input carries the same words as its accessibility label, so VoiceOver reads them once */}
      <Text
        style={[styles.label, { color: colors.textSecondary }]}
        accessibilityElementsHidden
        importantForAccessibility="no"
      >
        {label}
      </Text>
      {flex ? (
        <View style={styles.quantity}>
          {input}
          <Text pointerEvents="none" style={[styles.unit, { color: colors.textSecondary }]}>{key === 'calories' ? 'kcal' : 'g'}</Text>
        </View>
      ) : input}
      {key && error?.field === key ? (
        <Text style={[styles.error, { color: colors.error }]} accessibilityLiveRegion="polite">
          {error.message}
        </Text>
      ) : null}
    </View>
  );

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      style={styles.container}
    >
      <SheetHeader
        title={duplicating ? 'Duplicate Meal' : initialValues ? 'Edit Meal' : 'Add Meal'}
        left={{ label: 'Cancel', onPress: handleCancel, disabled: loading }}
        right={{ label: 'Save', accessibilityLabel: 'Save Meal', testID: 'save-meal', onPress: handleSubmit, busy: loading, emphasis: true }}
      />
      <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive">
        {!initialValues && recentMeals.length > 0 && !name && !calories && !protein && !carbs && !fat && !photoFilename && (
          <View style={styles.recent}>
            <Text style={[Typography.headline, { color: colors.text }]}>Recent meals</Text>
            <Text style={[Typography.footnote, { color: colors.textSecondary }]}>Tap to log · {dateLabel}</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.cards}>
              {recentMeals.map(meal => (
                <Pressable key={meal.id} disabled={loading} accessibilityRole="button"
                  accessibilityLabel={`Log ${meal.name}, ${meal.calories} kcal, ${dateLabel}`}
                  onPress={() => onSubmit(meal, true)}
                  style={({ pressed }) => [styles.recentCard, { backgroundColor: pressed ? colors.fillPrimary : colors.card, borderColor: colors.separator }]}>
                  <View style={styles.recentHeading}>
                    <Text style={[styles.recentName, { color: colors.text }]} numberOfLines={2}>{meal.name}</Text>
                    <Ionicons name="add-circle-outline" size={20} color={colors.tint} />
                  </View>
                  <Text style={[Typography.footnote, { color: colors.textSecondary }]}>{meal.calories} kcal · {Math.round(meal.protein)}g protein</Text>
                </Pressable>
              ))}
            </ScrollView>
          </View>
        )}
        {duplicating && <Text style={[styles.field, Typography.subhead, { color: colors.textSecondary }]}>Save a new entry · {dateLabel}</Text>}
        <Pressable
          onPress={() => setFoodSearchVisible(true)}
          style={({ pressed }) => [styles.searchButton, { borderColor: colors.tint }, pressed && { backgroundColor: colors.fillPrimary }]}
          accessibilityRole="button"
        >
          <Ionicons name="search" size={18} color={colors.tint} />
          <Text style={[styles.searchButtonText, { color: colors.tint }]}>Search Food</Text>
        </Pressable>

        {field(
          'Meal name',
          <TextInput
            style={[inputStyle, error?.field === 'name' && errorBorder]}
            placeholder="e.g. Chicken and rice"
            placeholderTextColor={colors.inputPlaceholder}
            value={name}
            onChangeText={(t) => { setName(t); setError(null); }}
            maxLength={100}
            autoFocus={!duplicating && (initialValues !== undefined || !recentMeals.length)}
            // Return moves on to Calories (the number pads after it have no Return key)
            returnKeyType="next"
            submitBehavior="submit"
            onSubmitEditing={() => caloriesRef.current?.focus()}
            accessibilityLabel="Meal name"
            accessibilityHint={error?.field === 'name' ? error.message : undefined}
          />,
          'name'
        )}

        <View style={styles.macroRow}>
          {field(
            'Calories',
            <TextInput
              ref={caloriesRef}
              style={[inputStyle, styles.amount, error?.field === 'calories' && errorBorder]}
              placeholder="0"
              placeholderTextColor={colors.inputPlaceholder}
              value={calories}
              onChangeText={(t) => { setCalories(t); if (error?.field === 'calories') setError(null); }}
              keyboardType="numeric"
              accessibilityLabel="Calories"
              accessibilityHint={error?.field === 'calories' ? error.message : undefined}
            />,
            'calories',
            true
          )}
          {field(
            'Protein',
            <TextInput
              style={[inputStyle, styles.amount]}
              placeholder="0"
              placeholderTextColor={colors.inputPlaceholder}
              value={protein}
              onChangeText={setProtein}
              keyboardType="numeric"
              accessibilityLabel="Protein in grams"
            />,
            undefined,
            true
          )}
        </View>

        <View style={styles.macroRow}>
          {field(
            'Carbs',
            <TextInput
              style={[inputStyle, styles.amount]}
              placeholder="0"
              placeholderTextColor={colors.inputPlaceholder}
              value={carbs}
              onChangeText={setCarbs}
              keyboardType="numeric"
              accessibilityLabel="Carbs in grams"
            />,
            undefined,
            true
          )}
          {field(
            'Fat',
            <TextInput
              style={[inputStyle, styles.amount]}
              placeholder="0"
              placeholderTextColor={colors.inputPlaceholder}
              value={fat}
              onChangeText={setFat}
              keyboardType="numeric"
              accessibilityLabel="Fat in grams"
            />,
            undefined,
            true
          )}
        </View>

        {/* Photo section */}
        {photoFilename ? (
          <View style={styles.photoPreview}>
            <Image source={{ uri: getMealPhotoUri(photoFilename) }} style={styles.previewImage} />
            <Pressable
              onPress={() => setPhotoFilename(null)}
              style={({ pressed }) => [styles.removePhoto, pressed && { opacity: 0.5 }]}
              // A 24 pt icon with a 44 pt tap area
              hitSlop={10}
              accessibilityLabel="Remove photo"
              accessibilityRole="button"
            >
              <Ionicons name="close-circle" size={24} color={colors.error} />
            </Pressable>
          </View>
        ) : (
          <Pressable
            onPress={handlePickPhoto}
            style={({ pressed }) => [styles.photoButton, { borderColor: colors.separator }, pressed && { backgroundColor: colors.fillPrimary }]}
            accessibilityRole="button"
          >
            {/* Secondary text, not system grey (3.3:1): it's a button label */}
            <Ionicons name="camera-outline" size={20} color={colors.textSecondary} />
            <Text style={[styles.photoButtonText, { color: colors.textSecondary }]}>Add Photo</Text>
          </Pressable>
        )}

        <FoodSearchModal
          visible={foodSearchVisible}
          onClose={() => setFoodSearchVisible(false)}
          onSelect={handleFoodSelected}
        />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContent: {
    padding: Spacing.lg,
  },
  recent: { gap: Spacing.xs, marginBottom: Spacing.lg },
  cards: { gap: Spacing.sm, paddingTop: Spacing.xs },
  recentCard: { width: 164, padding: Spacing.md, gap: Spacing.xs, justifyContent: 'space-between', borderRadius: Radius.medium, borderWidth: StyleSheet.hairlineWidth },
  recentHeading: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.xs },
  recentName: { flex: 1, ...Typography.subhead, fontWeight: '600' },
  searchButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.md,
    borderWidth: 1,
    borderRadius: Radius.medium,
    marginBottom: Spacing.md,
    gap: Spacing.sm,
  },
  searchButtonText: {
    ...Typography.subhead,
    fontWeight: '600',
  },
  // Label above, input, error below (the form pattern in DESIGN.md)
  field: {
    gap: Spacing.xs,
    marginBottom: Spacing.md,
  },
  label: {
    ...Typography.footnote,
    fontWeight: '600',
  },
  error: {
    ...Typography.footnote,
  },
  input: {
    ...Typography.body,
    borderWidth: 1,
    borderRadius: Radius.medium,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.md,
    minHeight: Layout.inputHeight,
  },
  quantity: { justifyContent: 'center' },
  unit: { ...Typography.footnote, position: 'absolute', right: Spacing.md },
  amount: { paddingRight: 54, fontVariant: ['tabular-nums'] },
  macroRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  macroInput: {
    flex: 1,
  },
  photoButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.md,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderRadius: Radius.medium,
    marginBottom: Spacing.lg,
    gap: Spacing.sm,
  },
  photoButtonText: {
    ...Typography.subhead,
  },
  photoPreview: {
    position: 'relative',
    marginBottom: Spacing.lg,
  },
  previewImage: {
    width: '100%',
    height: 160,
    borderRadius: Radius.medium,
  },
  removePhoto: {
    position: 'absolute',
    top: Spacing.sm,
    right: Spacing.sm,
  },
});
