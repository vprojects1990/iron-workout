import { useState } from 'react';
import { StyleSheet, Pressable, TextInput, Modal, AccessibilityInfo } from 'react-native';
import { View, Text, useColors } from '@/components/Themed';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Button } from '@/components/ui';
import { Typography } from '@/constants/Typography';
import { Spacing, Radius } from '@/constants/Spacing';
import { FULL_DAYS } from '@/constants/Labels';

const NAME_ERROR = 'Enter a workout name, like Upper or Push';
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export type WorkoutDay = {
  id: string;
  dayOfWeek: number; // 0-6
  suffix: string; // "Upper", "Push", etc.
  displayName: string; // "Monday - Upper"
};

type DayPickerProps = {
  workoutDays: WorkoutDay[];
  onAddDay: (day: WorkoutDay) => void;
  onRemoveDay: (dayId: string) => void;
};

export function DayPicker({ workoutDays, onAddDay, onRemoveDay }: DayPickerProps) {
  const colors = useColors();

  const [showSuffixModal, setShowSuffixModal] = useState(false);
  const [selectedDayIndex, setSelectedDayIndex] = useState<number | null>(null);
  const [suffix, setSuffix] = useState('');
  const [nameError, setNameError] = useState(false);

  const handleDayPress = (dayIndex: number) => {
    const existingDay = workoutDays.find(d => d.dayOfWeek === dayIndex);
    if (existingDay) {
      return;
    }
    Haptics.selectionAsync();
    setSelectedDayIndex(dayIndex);
    setSuffix('');
    setNameError(false);
    setShowSuffixModal(true);
  };

  const handleConfirmSuffix = () => {
    if (selectedDayIndex === null) return;

    const trimmedSuffix = suffix.trim();
    if (!trimmedSuffix) {
      // Said under the field, where the eye already is
      setNameError(true);
      AccessibilityInfo.announceForAccessibility(NAME_ERROR);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      return;
    }

    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const displayName = `${FULL_DAYS[selectedDayIndex]} - ${trimmedSuffix}`;
    const newDay: WorkoutDay = {
      id: `day-${Date.now()}-${Math.random().toString(36).substring(2, 11)}`,
      dayOfWeek: selectedDayIndex,
      suffix: trimmedSuffix,
      displayName,
    };

    onAddDay(newDay);
    setShowSuffixModal(false);
    setSelectedDayIndex(null);
    setSuffix('');
  };

  const isDaySelected = (dayIndex: number) => {
    return workoutDays.some(d => d.dayOfWeek === dayIndex);
  };

  const sortedDays = [...workoutDays].sort((a, b) => a.dayOfWeek - b.dayOfWeek);

  return (
    <View style={styles.container}>
      {/* Day buttons */}
      <View style={styles.daysRow}>
        {DAYS.map((day, index) => {
          const isSelected = isDaySelected(index);
          return (
            <Pressable
              key={day}
              style={({ pressed }) => [
                styles.dayButton,
                { backgroundColor: isSelected ? colors.buttonPrimary : colors.backgroundSecondary },
                pressed && { opacity: 0.7 },
              ]}
              accessibilityRole="button"
              accessibilityState={{ selected: isSelected }}
              onPress={() => handleDayPress(index)}
            >
              <Text
                style={[
                  styles.dayText,
                  { color: isSelected ? colors.textOnFill : colors.text },
                ]}
              >
                {day}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* Added days list */}
      {sortedDays.length > 0 && (
        <View style={styles.addedDaysList}>
          <Text style={[styles.addedDaysTitle, { color: colors.textSecondary }]}>Workout Days</Text>
          {sortedDays.map(day => (
            <View
              key={day.id}
              style={[styles.addedDayRow, { backgroundColor: colors.backgroundSecondary }]}
            >
              <Text style={[styles.addedDayName, { color: colors.text }]}>{day.displayName}</Text>
              <Pressable
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                  onRemoveDay(day.id);
                }}
                style={({ pressed }) => [styles.removeButton, pressed && { opacity: 0.5 }]}
                accessibilityRole="button"
                accessibilityLabel={`Remove ${day.displayName}`}
              >
                <Ionicons name="close-circle" size={22} color={colors.error} />
              </Pressable>
            </View>
          ))}
        </View>
      )}

      {/* Suffix input modal */}
      <Modal visible={showSuffixModal} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { backgroundColor: colors.card }]}>
            <Text style={[styles.modalTitle, { color: colors.text }]}>
              {selectedDayIndex !== null ? FULL_DAYS[selectedDayIndex] : ''}
            </Text>
            <Text style={[styles.modalSubtitle, { color: colors.textSecondary }]}>
              Enter workout name
            </Text>
            <TextInput
              style={[
                styles.suffixInput,
                { backgroundColor: colors.inputBackground, color: colors.text },
                nameError && { borderWidth: 1, borderColor: colors.error },
              ]}
              value={suffix}
              onChangeText={t => {
                setSuffix(t);
                setNameError(false);
              }}
              accessibilityLabel="Workout name"
              accessibilityHint={nameError ? NAME_ERROR : undefined}
              placeholder="e.g., Upper, Push, Legs"
              placeholderTextColor={colors.textTertiary}
              autoFocus
              onSubmitEditing={handleConfirmSuffix}
            />
            {nameError && (
              <Text style={[styles.fieldError, { color: colors.error }]} accessibilityLiveRegion="polite">
                {NAME_ERROR}
              </Text>
            )}
            <View style={styles.modalButtons}>
              <Button
                title="Cancel"
                variant="secondary"
                size="md"
                onPress={() => {
                  setShowSuffixModal(false);
                  setSelectedDayIndex(null);
                  setSuffix('');
                }}
                style={styles.modalButton}
              />
              <Button
                title="Add"
                variant="primary"
                size="md"
                onPress={handleConfirmSuffix}
                style={styles.modalButton}
              />
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  fieldError: {
    ...Typography.footnote,
    marginTop: Spacing.xs,
  },
  container: {
    backgroundColor: 'transparent',
  },
  daysRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: Spacing.xs,
    backgroundColor: 'transparent',
  },
  dayButton: {
    flex: 1,
    paddingVertical: Spacing.md,
    borderRadius: Radius.medium,
    alignItems: 'center',
  },
  dayText: {
    ...Typography.subhead,
    fontWeight: '500',
  },
  addedDaysList: {
    marginTop: Spacing.xl,
    backgroundColor: 'transparent',
  },
  addedDaysTitle: {
    ...Typography.subhead,
    fontWeight: '600',
    marginBottom: Spacing.md,
  },
  addedDayRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderRadius: Radius.medium,
    padding: Spacing.md,
    marginBottom: Spacing.sm,
  },
  addedDayName: {
    ...Typography.body,
    fontWeight: '500',
  },
  removeButton: {
    padding: 2,
  },
  // Modal styles
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.xl,
  },
  modalContent: {
    borderRadius: Radius.large,
    padding: Spacing.xl,
    width: '100%',
    maxWidth: 320,
  },
  modalTitle: {
    ...Typography.title2,
    textAlign: 'center',
    marginBottom: Spacing.xs,
  },
  modalSubtitle: {
    ...Typography.subhead,
    textAlign: 'center',
    marginBottom: Spacing.lg,
  },
  suffixInput: {
    padding: Spacing.md,
    borderRadius: Radius.medium,
    ...Typography.body,
    marginBottom: Spacing.xl,
  },
  modalButtons: {
    flexDirection: 'row',
    gap: Spacing.md,
    backgroundColor: 'transparent',
  },
  modalButton: {
    flex: 1,
  },
});
