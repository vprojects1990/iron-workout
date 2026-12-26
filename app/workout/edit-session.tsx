import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, ScrollView, TextInput, Pressable, Alert, AccessibilityInfo, View as RNView } from 'react-native';
import { useLocalSearchParams, useRouter, useNavigation } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from '@/utils/feedback';
import { eq } from 'drizzle-orm';
import { db } from '@/db';
import { setLogs, workoutSessions } from '@/db/schema';
import { fetchExercisesByIds } from '@/db/queries';
import { applySessionDiff } from '@/db/sessionEdits';
import { Text, View, useColors } from '@/components/Themed';
import { SheetHeader, SwipeableRow, Skeleton, CardBones } from '@/components/ui';
import { useSettings, convertWeight, convertToKg, type WeightUnit } from '@/hooks/useSettings';
import { diffSessionSets, isEmptyDiff, parseRow, weightText, type EditRow, type ParsedRow, type StoredSet } from '@/utils/sessionEdit';
import { formatSessionDate } from '@/components/history/groupSessionsByWeek';
import { Typography, TextStyles } from '@/constants/Typography';
import { Spacing, Radius } from '@/constants/Spacing';
import { logError } from '@/utils/errorLog';
import { setLabels } from '@/utils/previousSets';

type Group = { exerciseId: string; name: string; rows: EditRow[] };

let rowCounter = 0;
const newKey = () => `row-${Date.now()}-${rowCounter++}`;

/** Fix a finished workout's sets: change weight or reps, delete a set, or add a missed one. */
export default function EditSessionScreen() {
  const params = useLocalSearchParams<{ sessionId: string | string[] }>();
  const sessionId = Array.isArray(params.sessionId) ? params.sessionId[0] : params.sessionId;
  const router = useRouter();
  const colors = useColors();
  const { settings, loading: settingsLoading } = useSettings();
  const unit = settings.weightUnit as WeightUnit;

  const [title, setTitle] = useState('Edit Workout');
  const [subtitle, setSubtitle] = useState('');
  const [original, setOriginal] = useState<StoredSet[] | null>(null);
  const [groups, setGroups] = useState<Group[]>([]);
  // W / 1..n per exercise, worked out once per change
  const labelsByGroup = useMemo(() => new Map(groups.map(g => [g.exerciseId, setLabels(g.rows)])), [groups]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);

  // With unsaved edits, swiping the sheet down is disabled: Cancel asks before discarding
  const navigation = useNavigation();
  useEffect(() => {
    navigation.setOptions({ gestureEnabled: !dirty });
  }, [navigation, dirty]);

  // Load once the unit is known (rows are shown in it)
  useEffect(() => {
    if (!sessionId || settingsLoading || original) return;
    try {
      const session = db.select().from(workoutSessions).where(eq(workoutSessions.id, sessionId)).all()[0];
      if (!session || !session.completedAt) {
        Alert.alert('Workout not found', 'It may have been deleted.');
        router.back();
        return;
      }
      setTitle(session.templateName);
      setSubtitle(formatSessionDate(session.completedAt));
      const sets = db
        .select({ id: setLogs.id, exerciseId: setLogs.exerciseId, setNumber: setLogs.setNumber, weight: setLogs.weight, reps: setLogs.reps, isWarmup: setLogs.isWarmup })
        .from(setLogs)
        .where(eq(setLogs.sessionId, sessionId))
        .all();
      // Exercises in the order they were first logged (set ids start with a timestamp)
      const order: string[] = [];
      for (const s of [...sets].sort((a, b) => a.id.localeCompare(b.id))) {
        if (!order.includes(s.exerciseId)) order.push(s.exerciseId);
      }
      const names = new Map(fetchExercisesByIds(order).map(e => [e.id, e.name]));
      const toDisplay = (kg: number) => convertWeight(kg, unit);
      setOriginal(sets);
      setGroups(
        order.map(exerciseId => ({
          exerciseId,
          name: names.get(exerciseId) ?? 'Unknown exercise',
          rows: sets
            .filter(s => s.exerciseId === exerciseId)
            .sort((a, b) => a.setNumber - b.setNumber)
            .map(s => {
              const text = weightText(s.weight, toDisplay);
              return {
                key: s.id,
                id: s.id,
                exerciseId,
                weightText: text,
                repsText: `${s.reps}`,
                initialWeightText: text,
                originalWeightKg: s.weight,
                isWarmup: s.isWarmup,
              };
            }),
        }))
      );
    } catch (e) {
      logError('load-edit-session', e);
      Alert.alert('Couldn’t load this workout', 'Please try again.');
      router.back();
    }
  }, [sessionId, settingsLoading, original, unit, router]);

  const totalSets = useMemo(() => groups.reduce((n, g) => n + g.rows.length, 0), [groups]);

  const updateRow = (key: string, patch: Partial<EditRow>) => {
    setGroups(gs => gs.map(g => ({ ...g, rows: g.rows.map(r => (r.key === key ? { ...r, ...patch } : r)) })));
    setErrors(e => {
      if (!e[key]) return e;
      const { [key]: _removed, ...rest } = e;
      return rest;
    });
    setDirty(true);
  };

  const deleteRow = (key: string) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setGroups(gs => gs.map(g => ({ ...g, rows: g.rows.filter(r => r.key !== key) })));
    setDirty(true);
  };

  const addSet = (exerciseId: string) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setGroups(gs =>
      gs.map(g => {
        if (g.exerciseId !== exerciseId) return g;
        const last = g.rows[g.rows.length - 1];
        return {
          ...g,
          rows: [
            ...g.rows,
            {
              key: newKey(),
              id: null,
              exerciseId,
              weightText: last?.weightText ?? '',
              repsText: last?.repsText ?? '',
              initialWeightText: '',
              originalWeightKg: null,
            },
          ],
        };
      })
    );
    setDirty(true);
  };

  const handleSave = () => {
    if (!sessionId || !original || saving) return;
    if (totalSets === 0) {
      Alert.alert('A workout needs at least one set', 'To remove the whole workout, delete it from History instead.');
      return;
    }
    const parsed: ParsedRow[] = [];
    const found: Record<string, string> = {};
    for (const g of groups) {
      for (const r of g.rows) {
        const result = parseRow(r, n => convertToKg(n, unit));
        if ('error' in result) found[r.key] = result.error;
        else parsed.push(result);
      }
    }
    if (Object.keys(found).length > 0) {
      setErrors(found);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      const count = Object.keys(found).length;
      AccessibilityInfo.announceForAccessibility(
        `${count === 1 ? 'One set needs' : `${count} sets need`} fixing. ${Object.values(found)[0]}`
      );
      return;
    }
    const diff = diffSessionSets(original, parsed);
    if (isEmptyDiff(diff)) {
      router.back();
      return;
    }
    setSaving(true);
    try {
      applySessionDiff(sessionId, diff);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      router.back();
    } catch (e) {
      setSaving(false);
      logError('edit-session', e);
      Alert.alert('Couldn’t save your changes', 'Please try again. Nothing was changed.');
    }
  };

  const handleCancel = () => {
    if (!dirty) {
      router.back();
      return;
    }
    Alert.alert('Discard changes?', 'Your edits to this workout won’t be saved.', [
      { text: 'Keep Editing', style: 'cancel' },
      { text: 'Discard', style: 'destructive', onPress: () => router.back() },
    ]);
  };

  const inputStyle = (hasError: boolean) => [
    styles.input,
    {
      backgroundColor: colors.inputBackground,
      color: colors.text,
      borderColor: hasError ? colors.error : colors.inputBorder,
      borderWidth: hasError ? 1.5 : StyleSheet.hairlineWidth,
    },
  ];

  return (
    <View style={[styles.container, { backgroundColor: colors.groupedBackground }]}>
      <SheetHeader
        title={title}
        left={{ label: 'Cancel', onPress: handleCancel }}
        right={{ label: 'Save', emphasis: true, busy: saving, disabled: !original, onPress: handleSave }}
      />
      {!original ? (
        <View style={styles.loading}>
          <Skeleton>
            <CardBones header rows={3} />
            <CardBones header rows={3} />
          </Skeleton>
        </View>
      ) : (
        <ScrollView
          style={styles.container}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          automaticallyAdjustKeyboardInsets
        >
            <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
              {subtitle}. Swipe a set left to delete it.
            </Text>
            {groups.map(g => (
              <RNView key={g.exerciseId} style={styles.groupBlock}>
                <Text style={[styles.exerciseName, { color: colors.text }]} accessibilityRole="header">
                  {g.name}
                </Text>
                <RNView style={[styles.group, { backgroundColor: colors.card, borderColor: colors.separator }]}>
                  <RNView style={styles.columns}>
                    <Text style={[styles.columnLabel, styles.setCol, { color: colors.textSecondary }]}>Set</Text>
                    <Text style={[styles.columnLabel, styles.inputCol, { color: colors.textSecondary }]}>{unit}</Text>
                    <Text style={[styles.columnLabel, styles.inputCol, { color: colors.textSecondary }]}>Reps</Text>
                  </RNView>
                  {g.rows.length === 0 ? (
                    <Text style={[styles.noSets, { color: colors.textSecondary }]}>No sets. Add one, or Save to leave this exercise out.</Text>
                  ) : null}
                  {g.rows.map((r, i, rows) => {
                    const label = (labelsByGroup.get(g.exerciseId) ?? setLabels(rows))[i];
                    const spoken = r.isWarmup ? 'warm-up set' : `set ${label}`;
                    return (
                    <SwipeableRow
                      key={r.key}
                      itemId={r.key}
                      variant="flat"
                      onDelete={() => deleteRow(r.key)}
                      deleteLabel={`Delete ${g.name} ${spoken}`}
                      style={{ backgroundColor: colors.card }}
                    >
                      <RNView style={[styles.row, { backgroundColor: colors.card }]}>
                        <Text style={[styles.setNumber, styles.setCol, { color: colors.textSecondary }]}>{label}</Text>
                        <TextInput
                          style={[inputStyle(!!errors[r.key]), styles.inputCol]}
                          value={r.weightText}
                          onChangeText={t => updateRow(r.key, { weightText: t })}
                          keyboardType="decimal-pad"
                          placeholder="0"
                          placeholderTextColor={colors.inputPlaceholder}
                          maxLength={7}
                          accessibilityLabel={`${g.name}, ${spoken}, weight in ${unit}`}
                        />
                        <TextInput
                          style={[inputStyle(!!errors[r.key]), styles.inputCol]}
                          value={r.repsText}
                          onChangeText={t => updateRow(r.key, { repsText: t })}
                          keyboardType="number-pad"
                          placeholder="reps"
                          placeholderTextColor={colors.inputPlaceholder}
                          maxLength={3}
                          accessibilityLabel={`${g.name}, ${spoken}, reps`}
                        />
                      </RNView>
                      {errors[r.key] ? (
                        <Text style={[styles.error, { color: colors.error }]}>{errors[r.key]}</Text>
                      ) : null}
                    </SwipeableRow>
                    );
                  })}
                  <Pressable
                    onPress={() => addSet(g.exerciseId)}
                    style={({ pressed }) => [styles.addSet, pressed && { backgroundColor: colors.fillPrimary }]}
                    accessibilityRole="button"
                    accessibilityLabel={`Add a set to ${g.name}`}
                  >
                    <Ionicons name="add" size={18} color={colors.tint} />
                    <Text style={[styles.addSetText, { color: colors.tint }]}>Add Set</Text>
                  </Pressable>
                </RNView>
              </RNView>
            ))}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  loading: {
    padding: Spacing.lg,
  },
  content: {
    padding: Spacing.lg,
    paddingBottom: Spacing.section * 2,
    gap: Spacing.xl,
  },
  subtitle: {
    ...Typography.footnote,
    marginHorizontal: Spacing.xs,
    marginBottom: -Spacing.sm,
  },
  groupBlock: {
    gap: Spacing.sm,
  },
  exerciseName: {
    ...Typography.headline,
    marginHorizontal: Spacing.xs,
  },
  group: {
    borderRadius: Radius.large,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  columns: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.md,
    paddingBottom: Spacing.xs,
  },
  columnLabel: {
    ...TextStyles.statLabel,
    textAlign: 'center',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.xs,
  },
  setCol: {
    width: 32,
  },
  inputCol: {
    flex: 1,
  },
  setNumber: {
    ...TextStyles.numericSmall,
    textAlign: 'center',
  },
  input: {
    height: 44,
    borderRadius: Radius.medium,
    textAlign: 'center',
    ...TextStyles.numericInput,
    fontSize: 20,
    lineHeight: undefined,
    paddingVertical: 0,
  },
  error: {
    ...Typography.footnote,
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.xs,
    marginLeft: 32 + Spacing.md,
  },
  noSets: {
    ...Typography.footnote,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
  },
  addSet: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    minHeight: 44,
    paddingHorizontal: Spacing.lg,
  },
  addSetText: {
    ...Typography.body,
    fontWeight: '600',
  },
});
