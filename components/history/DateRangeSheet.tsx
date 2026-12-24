import type { WorkoutHistoryItem } from '@/types';
import type { WeightUnit } from '@/hooks/useSettings';
import { HistoryCalendar } from './HistoryCalendar';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Modal, ScrollView, Pressable, StyleSheet, View } from 'react-native';
import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { Ionicons } from '@expo/vector-icons';
import { Text, useColors } from '@/components/Themed';
import { SheetHeader } from '@/components/ui/SheetHeader';
import { Typography } from '@/constants/Typography';
import { Spacing, Radius } from '@/constants/Spacing';
import { RANGE_PRESETS, startOfDay, endOfDay, type DateRange, type RangePreset } from '@/utils/historyRange';
import { haptics } from '@/utils/haptics';

type Props = {
  sessions?: WorkoutHistoryItem[];
  unit?: WeightUnit;
  dates?: Date[];
  visible: boolean;
  /** null is All time. */
  range: DateRange | null;
  /** The oldest workout, so the pickers can't go before it. */
  earliest: Date | null;
  onClose: () => void;
  onApply: (range: DateRange | null) => void;
};

/** Pick a preset (applies at once) or a custom From/To range (applies with Done). */
export function DateRangeSheet({ sessions, unit, dates, visible, range, earliest, onClose, onApply }: Props) {
  const colors = useColors();
  // Picker limits as whole days, rebuilt only when the sheet opens or the data changes
  const dayKey = visible ? new Date().toDateString() : '';
  const maxDate = useMemo(() => endOfDay(new Date()), [dayKey]);
  const minDate = useMemo(() => (earliest ? startOfDay(earliest) : undefined), [earliest?.getTime()]);
  const [custom, setCustom] = useState(false);
  const [from, setFrom] = useState(() => new Date());
  const [to, setTo] = useState(() => new Date());

  // Each opening starts from the range in use. Only on opening: a refetch while open (new
  // Date objects for `earliest`) must not wipe the dates being picked.
  const wasVisible = useRef(false);
  useEffect(() => {
    const opened = visible && !wasVisible.current;
    wasVisible.current = visible;
    if (!opened) return;
    const now = new Date();
    if (range?.kind === 'custom') {
      setCustom(true);
      setFrom(range.from);
      setTo(range.to);
    } else {
      setCustom(false);
      const monthAgo = new Date(now.getFullYear(), now.getMonth() - 1, now.getDate());
      setFrom(earliest && earliest > monthAgo ? earliest : monthAgo);
      setTo(now);
    }
  }, [visible, range, earliest]);

  const selectedPreset: RangePreset | 'custom' = custom ? 'custom' : range?.kind === 'preset' ? range.preset : 'all';

  const pickPreset = (preset: RangePreset) => {
    haptics.selection();
    onApply(preset === 'all' ? null : { kind: 'preset', preset });
  };

  const onFrom = (_: DateTimePickerEvent, d?: Date) => {
    if (!d) return;
    setFrom(d);
    if (d > to) setTo(d);
  };
  const onTo = (_: DateTimePickerEvent, d?: Date) => {
    if (!d) return;
    setTo(d);
    if (d < from) setFrom(d);
  };

  const row = (key: RangePreset | 'custom', label: string, onPress: () => void, first: boolean) => {
    const selected = selectedPreset === key;
    return (
      <View key={key}>
        {!first ? <View style={[styles.separator, { backgroundColor: colors.separator }]} /> : null}
        <Pressable
          onPress={onPress}
          style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.separator }]}
          accessibilityRole="radio"
          accessibilityState={{ selected }}
        >
          <Text style={[styles.rowText, { color: colors.text }]}>{label}</Text>
          {selected ? <Ionicons name="checkmark" size={20} color={colors.tint} /> : null}
        </Pressable>
      </View>
    );
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={[styles.container, { backgroundColor: colors.groupedBackground }]}>
        <SheetHeader
          title="Show Workouts"
          left={{ label: 'Cancel', onPress: onClose }}
          right={custom ? { label: 'Done', onPress: () => onApply({ kind: 'custom', from, to }) } : undefined}
        />
        <ScrollView contentContainerStyle={styles.content}>
          {visible && dates && (
            <HistoryCalendar sessions={sessions} unit={unit} dates={dates}
              selected={range?.kind === 'custom' && range.from.toDateString() === range.to.toDateString() ? range.from : undefined}
              onPick={date => onApply({ kind: 'custom', from: date, to: date })} />
          )}
          <View
            style={[styles.group, { backgroundColor: colors.card, borderColor: colors.separator }]}
            accessibilityRole="radiogroup"
          >
            {RANGE_PRESETS.map((p, i) => row(p.preset, p.label, () => pickPreset(p.preset), i === 0))}
            {row('custom', 'Custom range', () => {
              haptics.selection();
              setCustom(true);
            }, false)}
          </View>

          {custom ? (
            <View style={[styles.group, { backgroundColor: colors.card, borderColor: colors.separator }]}>
              <View style={styles.pickerRow}>
                <Text style={[styles.rowText, { color: colors.text }]}>From</Text>
                <DateTimePicker
                  value={from}
                  mode="date"
                  display="compact"
                  minimumDate={minDate}
                  maximumDate={maxDate}
                  onChange={onFrom}
                  accentColor={colors.tint}
                  accessibilityLabel="From date"
                />
              </View>
              <View style={[styles.separator, { backgroundColor: colors.separator }]} />
              <View style={styles.pickerRow}>
                <Text style={[styles.rowText, { color: colors.text }]}>To</Text>
                <DateTimePicker
                  value={to}
                  mode="date"
                  display="compact"
                  minimumDate={minDate}
                  maximumDate={maxDate}
                  onChange={onTo}
                  accentColor={colors.tint}
                  accessibilityLabel="To date"
                />
              </View>
            </View>
          ) : null}
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: Spacing.lg, gap: Spacing.lg },
  group: { borderRadius: Radius.large, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  row: {
    minHeight: 48,
    paddingHorizontal: Spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  pickerRow: {
    minHeight: 52,
    paddingHorizontal: Spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  rowText: { ...Typography.body },
  separator: { height: StyleSheet.hairlineWidth, marginLeft: Spacing.lg },
});

export default DateRangeSheet;
