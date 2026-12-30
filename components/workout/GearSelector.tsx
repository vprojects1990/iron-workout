import { useState, useSyncExternalStore } from 'react';
import { Modal, Pressable, ScrollView, TextInput, View } from 'react-native';
import { Text, useColors } from '@/components/Themed';
import { SheetHeader } from '@/components/ui/SheetHeader';
import { Typography } from '@/constants/Typography';
import { activeGym, changeGear, gearChoice, gearLabels, convertLoad, type Unit } from '@/utils/equipment';
import { getPreferences, subscribePreferences } from '@/utils/personalisation';
import { update } from '@/db/savePreferences';
import type { WorkoutExercise } from '@/types';

export function GearSelector({
  exercise,
  unit,
  onChange,
}: {
  exercise: WorkoutExercise;
  unit: Unit;
  onChange?: () => void;
}) {
  const c = useColors();
  const [open, setOpen] = useState(false);
  const [base, setBase] = useState('');
  const data = useSyncExternalStore(subscribePreferences, getPreferences).equipment;
  const choice = gearChoice(data, exercise.exerciseId);
  const selected = choice?.type ?? exercise.equipment;
  const row = { flexDirection: 'row' as const, alignItems: 'center' as const, minHeight: 48, gap: 10 };
  const valid = /^\d{1,3}([.,]\d{1,2})?$/.test(base);
  function choose(type: string) {
    if (type === 'plateLoaded' && !valid) return;
    const kg = type === 'plateLoaded' ? convertLoad(Number(base.replace(',', '.')), unit, 'kg') : undefined;
    if (update({ equipment: changeGear(data, exercise.exerciseId, type, kg) })) {
      setOpen(false);
      onChange?.();
    }
  }
  return (
    <>
      <Pressable
        accessibilityLabel={'Choose equipment for ' + exercise.name}
        accessibilityRole="button"
        style={row}
        onPress={() => {
          setBase(String(convertLoad(choice?.baseKg ?? 0, 'kg', unit)));
          setOpen(true);
        }}
      >
        <Text style={Typography.headline}>Equipment</Text>
        <Text style={[Typography.body, { flex: 1, textAlign: 'right', color: c.tint }]}>
          {gearLabels[selected] ?? selected} ›
        </Text>
      </Pressable>
      {open && (
        <Modal visible presentationStyle="pageSheet" animationType="slide" onRequestClose={() => setOpen(false)}>
          <View style={{ flex: 1, backgroundColor: c.groupedBackground }}>
            <SheetHeader title="Equipment" left={{ label: 'Cancel', onPress: () => setOpen(false) }} />
            <ScrollView
              automaticallyAdjustKeyboardInsets
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{ padding: 18, gap: 12 }}
            >
              <Text style={Typography.title3}>{exercise.name}</Text>
              <Text style={[Typography.footnote, { color: c.textSecondary }]}>
                Saved for this exercise · {activeGym(data)?.name ?? 'Standard profile'}
              </Text>
              <View style={{ backgroundColor: c.card, borderRadius: 14, paddingHorizontal: 14 }}>
                {Object.entries(gearLabels).map(([key, label]) => (
                  <Pressable
                    key={key}
                    accessibilityLabel={'Select ' + label}
                    accessibilityRole="button"
                    accessibilityState={{ selected: key === selected }}
                    style={row}
                    disabled={key === 'plateLoaded' && !valid}
                    onPress={() => choose(key)}
                  >
                    <Text style={[Typography.body, { flex: 1 }]}>{label}</Text>
                    {key === selected && <Text style={{ color: c.tint }}>✓</Text>}
                  </Pressable>
                ))}
              </View>
              <View style={row}>
                <Text style={[Typography.subhead, { flex: 1 }]}>Plate-loaded starting resistance ({unit})</Text>
                <TextInput
                  accessibilityLabel="Starting resistance"
                  selectTextOnFocus
                  value={base}
                  onChangeText={setBase}
                  keyboardType="decimal-pad"
                  style={{ backgroundColor: c.card, color: c.text, padding: 12, minWidth: 80, borderRadius: 10 }}
                />
              </View>
              <Text style={[Typography.footnote, { color: c.textSecondary }]}>
                Enter the unloaded resistance before selecting Plate-loaded machine. Plates are added in pairs.
              </Text>
              {choice && (
                <Pressable style={row} accessibilityRole="button" onPress={() => choose('')}>
                  <Text style={{ color: c.tint }}>
                    Reset to {gearLabels[exercise.equipment] ?? exercise.equipment}
                  </Text>
                </Pressable>
              )}
            </ScrollView>
          </View>
        </Modal>
      )}
    </>
  );
}
