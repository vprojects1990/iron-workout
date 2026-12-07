import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActionSheetIOS,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View as RNView,
} from 'react-native';
import { useFocusEffect, useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Text, View, useColors } from '@/components/Themed';
import { Button, SheetHeader, SwipeableRow, Skeleton, CardBones } from '@/components/ui';
import { FULL_DAYS } from '@/constants/Labels';
import { Typography } from '@/constants/Typography';
import { Spacing, Radius } from '@/constants/Spacing';
import { useWorkoutMutations } from '@/hooks/useWorkoutTemplates';
import { useActiveWorkoutContext } from '@/contexts/ActiveWorkoutContext';
import { applySplitEdit, loadExerciseCounts, loadSplitForEdit, type SplitForEdit } from '@/db/splitEdits';
import {
  firstFreeWeekday,
  isEmptyPlan,
  planSplitEdit,
  sortDays,
  toEditableDays,
  validateSplitEdit,
  type EditableDay,
} from '@/utils/splitEdit';
import { haptics } from '@/utils/haptics';
import { logError } from '@/utils/errorLog';

const SHORT_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** A route param as one trimmed string, or null when it's missing, empty or repeated oddly. */
function oneParam(value: string | string[] | undefined): string | null {
  const v = Array.isArray(value) ? value[0] : value;
  return v && v.trim() ? v.trim() : null;
}

/**
 * Edit Split: the split's name and description, and its days (name, weekday, add, remove).
 * The arrow on a day opens the day editor for its exercises. Opened with `splitId`, or with
 * `standalone=1` for the workouts that aren't in a split. Structure changes are written on Save;
 * exercise changes are saved by the day editor itself.
 */
export default function EditSplitScreen() {
  const params = useLocalSearchParams<{ splitId?: string | string[]; standalone?: string | string[] }>();
  const isSplit = oneParam(params.standalone) !== '1';
  const splitId = isSplit ? oneParam(params.splitId) : null;
  const router = useRouter();
  const navigation = useNavigation();
  const colors = useColors();
  const { deleteWorkoutSplit } = useWorkoutMutations();
  const { activeWorkout } = useActiveWorkoutContext();
  const activeTemplateId = activeWorkout?.templateId ?? null;

  const [original, setOriginal] = useState<SplitForEdit | null>(null);
  const [missing, setMissing] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [days, setDays] = useState<EditableDay[]>([]);
  const daysRef = useRef(days);
  daysRef.current = days;

  useEffect(() => {
    // A split link with no usable id has nothing to edit
    if (isSplit && !splitId) {
      setMissing(true);
      return;
    }
    let cancelled = false;
    loadSplitForEdit(splitId)
      .then(loaded => {
        if (cancelled) return;
        if (!loaded) {
          setMissing(true);
          return;
        }
        setOriginal(loaded);
        setName(loaded.name ?? '');
        setDescription(loaded.description ?? '');
        setDays(toEditableDays(loaded.days));
      })
      .catch(e => {
        logError('edit-split-load', e);
        if (!cancelled) setMissing(true);
      });
    return () => {
      cancelled = true;
    };
  }, [isSplit, splitId]);

  // Coming back from the day editor: refresh exercise counts, keeping unsaved edits
  useFocusEffect(
    useCallback(() => {
      const ids = daysRef.current.flatMap(d => (d.id ? [d.id] : []));
      if (ids.length === 0) return;
      let counts: Map<string, number>;
      try {
        counts = loadExerciseCounts(ids);
      } catch (e) {
        logError('edit-split-counts', e);
        return;
      }
      setDays(prev => prev.map(d => (d.id && counts.has(d.id) ? { ...d, exerciseCount: counts.get(d.id) ?? 0 } : d)));
    }, [])
  );

  const plan = useMemo(
    () => (original ? planSplitEdit(original, { name: isSplit ? name : null, description, days }) : null),
    [original, isSplit, name, description, days]
  );
  const isDirty = plan !== null && !isEmptyPlan(plan);

  useEffect(() => {
    navigation.setOptions({ gestureEnabled: !isDirty });
  }, [navigation, isDirty]);

  const dayLabel = (day: EditableDay) => day.suffix.trim() || (isSplit ? 'New day' : 'New workout');

  const updateDay = (key: string, patch: Partial<EditableDay>) =>
    setDays(prev => prev.map(d => (d.key === key ? { ...d, ...patch } : d)));

  const chooseWeekday = (day: EditableDay) => {
    const taken = new Set(days.filter(d => d.key !== day.key).map(d => d.dayOfWeek));
    const options = [...FULL_DAYS, 'Any day', 'Cancel'];
    haptics.selection();
    ActionSheetIOS.showActionSheetWithOptions(
      {
        title: `${dayLabel(day)}: which weekday?`,
        options,
        cancelButtonIndex: options.length - 1,
        disabledButtonIndices: FULL_DAYS.map((_, i) => i).filter(i => taken.has(i)),
      },
      index => {
        if (index === options.length - 1) return;
        const dayOfWeek = index === FULL_DAYS.length ? null : index;
        setDays(prev => sortDays(prev.map(d => (d.key === day.key ? { ...d, dayOfWeek } : d))));
      }
    );
  };

  const addDay = () => {
    haptics.selection();
    const key = `new-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
    // A split day takes the first free weekday; a standalone workout (or an eighth day) has none
    setDays(prev =>
      sortDays([...prev, { key, id: null, suffix: '', dayOfWeek: isSplit ? firstFreeWeekday(prev) : null, exerciseCount: 0 }])
    );
  };

  const removeDay = (day: EditableDay) => {
    if (day.id && day.id === activeTemplateId) {
      haptics.warning();
      Alert.alert(`${dayLabel(day)} is in progress`, 'Finish or discard that workout before removing this day.');
      return;
    }
    setDays(prev => prev.filter(d => d.key !== day.key));
  };

  const openDay = (day: EditableDay) => {
    if (!day.id) return;
    router.push(`/workout/edit-template?templateId=${day.id}`);
  };

  const save = () => {
    if (!plan) return;
    try {
      applySplitEdit(splitId, plan);
      haptics.success();
      router.back();
    } catch (e) {
      logError('edit-split-save', e);
      Alert.alert('Couldn’t save changes', 'Nothing was changed. Please try again.');
    }
  };

  const handleSave = () => {
    if (!plan || !original) return;
    if (!isDirty) {
      router.back();
      return;
    }
    const errors = validateSplitEdit(isSplit ? name : null, days);
    if (errors.length > 0) {
      haptics.warning();
      Alert.alert('Can’t save yet', errors.join('\n'));
      return;
    }
    // Removing a day also removes its exercise list; say so before it happens
    const removedWithExercises = original.days.filter(d => plan.deletes.includes(d.id) && d.exerciseCount > 0);
    if (removedWithExercises.length > 0) {
      const names = removedWithExercises.map(d => d.name).join(', ');
      haptics.warning();
      Alert.alert(
        removedWithExercises.length === 1 ? 'Remove 1 day?' : `Remove ${removedWithExercises.length} days?`,
        `${names} and ${removedWithExercises.length === 1 ? 'its' : 'their'} exercises will be removed. Your logged workouts stay in History.`,
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Remove and Save', style: 'destructive', onPress: save },
        ]
      );
      return;
    }
    save();
  };

  const handleCancel = () => {
    if (!isDirty) {
      router.back();
      return;
    }
    Alert.alert(
      'Discard changes?',
      'Changes to names, weekdays and days will be lost. Exercise changes made in a day’s editor are already saved.',
      [
        { text: 'Keep Editing', style: 'cancel' },
        { text: 'Discard', style: 'destructive', onPress: () => router.back() },
      ]
    );
  };

  const handleDeleteSplit = () => {
    if (!splitId || !original) return;
    if (activeTemplateId && original.days.some(d => d.id === activeTemplateId)) {
      haptics.warning();
      Alert.alert('A workout from this split is in progress', 'Finish or discard it before deleting the split.');
      return;
    }
    const count = original.days.length;
    haptics.warning();
    Alert.alert(
      `Delete ${original.name}?`,
      `Its ${count} ${count === 1 ? 'workout' : 'workouts'} will be deleted too. Your logged history stays.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            void (async () => {
              try {
                await deleteWorkoutSplit(splitId);
                router.back();
              } catch (e) {
                logError('delete-split', e);
                Alert.alert('Couldn’t delete the split', 'Please try again.');
              }
            })();
          },
        },
      ]
    );
  };

  const title = isSplit ? 'Edit Split' : 'Edit Workouts';

  if (missing) {
    return (
      <View style={[styles.container, { backgroundColor: colors.groupedBackground }]}>
        <SheetHeader title={title} left={{ label: 'Close', onPress: () => router.back() }} />
        <View style={styles.centered}>
          <Text style={[styles.footnote, { color: colors.textSecondary }]}>
            {isSplit ? 'This split no longer exists.' : 'These workouts couldn’t be loaded.'}
          </Text>
        </View>
      </View>
    );
  }

  if (!original) {
    return (
      <View style={[styles.container, { backgroundColor: colors.groupedBackground }]}>
        <SheetHeader title={title} left={{ label: 'Cancel', onPress: () => router.back() }} />
        <View style={styles.skeleton}>
          <Skeleton>
            <CardBones rows={4} />
          </Skeleton>
        </View>
      </View>
    );
  }

  const fieldStyle = [styles.field, { color: colors.text, backgroundColor: colors.card }];

  return (
    <View style={[styles.container, { backgroundColor: colors.groupedBackground }]}>
      <SheetHeader
        title={title}
        left={{ label: 'Cancel', onPress: handleCancel }}
        right={{ label: 'Save', emphasis: true, onPress: handleSave }}
      />
      <ScrollView
        style={styles.flex}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
      >
        {isSplit && (
          <>
            <Text style={[styles.sectionLabel, { color: colors.textSecondary }]}>DETAILS</Text>
            <RNView style={[styles.group, { backgroundColor: colors.card, borderColor: colors.separator }]}>
              <TextInput
                value={name}
                onChangeText={setName}
                placeholder="Split name"
                placeholderTextColor={colors.textTertiary}
                style={fieldStyle}
                accessibilityLabel="Split name"
                returnKeyType="done"
                maxLength={60}
              />
              <RNView style={[styles.separator, { backgroundColor: colors.separator }]} />
              <TextInput
                value={description}
                onChangeText={setDescription}
                placeholder="Description (optional)"
                placeholderTextColor={colors.textTertiary}
                style={fieldStyle}
                accessibilityLabel="Split description"
                returnKeyType="done"
                maxLength={120}
              />
            </RNView>
          </>
        )}

        <Text style={[styles.sectionLabel, { color: colors.textSecondary }]}>{isSplit ? 'DAYS' : 'WORKOUTS'}</Text>
        <RNView style={[styles.group, { backgroundColor: colors.card, borderColor: colors.separator }]}>
          {days.map((day, i) => (
            <RNView key={day.key}>
              {i > 0 && <RNView style={[styles.separator, { backgroundColor: colors.separator }]} />}
              <SwipeableRow
                itemId={day.key}
                variant="flat"
                onDelete={() => removeDay(day)}
                deleteLabel={`Remove ${dayLabel(day)}`}
                style={[styles.flatSwipe, { backgroundColor: colors.card }]}
              >
                <RNView style={styles.dayRow}>
                  <RNView style={styles.dayMain}>
                    <TextInput
                      value={day.suffix}
                      onChangeText={t => updateDay(day.key, { suffix: t })}
                      placeholder="Name, e.g. Upper"
                      placeholderTextColor={colors.textTertiary}
                      style={[styles.dayName, { color: colors.text }]}
                      accessibilityLabel={isSplit ? 'Day name' : 'Workout name'}
                      returnKeyType="done"
                      maxLength={40}
                    />
                    <Text style={[styles.footnote, { color: colors.textTertiary }]}>
                      {day.id
                        ? `${day.exerciseCount} ${day.exerciseCount === 1 ? 'exercise' : 'exercises'}`
                        : 'Save to add exercises'}
                    </Text>
                  </RNView>
                  <Pressable
                    onPress={() => chooseWeekday(day)}
                    // A 44 pt tap area around the 32 pt pill (hitSlop would be clipped by the swipe row)
                    style={styles.weekdayTarget}
                    accessibilityRole="button"
                    accessibilityLabel={`${dayLabel(day)}, weekday: ${day.dayOfWeek === null ? 'any day' : FULL_DAYS[day.dayOfWeek]}`}
                    accessibilityHint="Choose the weekday"
                  >
                    {({ pressed }) => (
                      <RNView style={[styles.weekday, { backgroundColor: pressed ? colors.fillSecondary : colors.fillTertiary }]}>
                        <Text style={[styles.weekdayText, { color: colors.text }]}>
                          {day.dayOfWeek === null ? 'Any' : SHORT_DAYS[day.dayOfWeek]}
                        </Text>
                      </RNView>
                    )}
                  </Pressable>
                  {day.id ? (
                    <Pressable
                      onPress={() => openDay(day)}
                      style={({ pressed }) => [styles.chevron, pressed && { opacity: 0.5 }]}
                      accessibilityRole="button"
                      accessibilityLabel={`Edit exercises for ${dayLabel(day)}`}
                    >
                      <Ionicons name="chevron-forward" size={20} color={colors.textTertiary} />
                    </Pressable>
                  ) : (
                    <RNView style={styles.chevron} />
                  )}
                </RNView>
              </SwipeableRow>
            </RNView>
          ))}
          {days.length > 0 && <RNView style={[styles.separator, { backgroundColor: colors.separator }]} />}
          <Pressable
            onPress={addDay}
            style={({ pressed }) => [styles.addRow, pressed && { backgroundColor: colors.fillPrimary }]}
            accessibilityRole="button"
            accessibilityLabel={isSplit ? 'Add day' : 'Add workout'}
          >
            <Ionicons name="add" size={20} color={colors.tint} />
            <Text style={[styles.addText, { color: colors.tint }]}>{isSplit ? 'Add Day' : 'Add Workout'}</Text>
          </Pressable>
        </RNView>
        <Text style={[styles.hint, { color: colors.textTertiary }]}>
          {isSplit
            ? 'Tap the arrow to change a day’s exercises. Swipe left to remove a day; your logged workouts stay in History.'
            : 'Tap the arrow to change a workout’s exercises. Swipe left to remove one; your logged workouts stay in History.'}
        </Text>

        {isSplit && <Button title="Delete Split" variant="destructive" onPress={handleDeleteSplit} style={styles.delete} />}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  flex: { flex: 1 },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: 'transparent' },
  skeleton: { padding: Spacing.lg },
  content: { padding: Spacing.lg, paddingBottom: Spacing.xxxl },
  sectionLabel: {
    ...Typography.footnote,
    marginTop: Spacing.lg,
    marginBottom: Spacing.sm,
    marginLeft: Spacing.lg,
  },
  group: {
    borderRadius: Radius.large,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  // SwipeableRow is a rounded card by default; inside a grouped list it must sit flush
  flatSwipe: { marginBottom: 0, borderRadius: 0 },
  separator: { height: StyleSheet.hairlineWidth, marginLeft: Spacing.lg },
  field: {
    ...Typography.body,
    minHeight: 44,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
  },
  dayRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 60,
    paddingLeft: Spacing.lg,
    gap: Spacing.sm,
  },
  dayMain: { flex: 1, paddingVertical: Spacing.sm },
  // 44 pt to tap, reaching into the row's padding above and the gap below, so the row keeps
  // its height (the name sits where it did)
  dayName: { ...Typography.headline, minHeight: 44, marginTop: -Spacing.sm, marginBottom: -(Spacing.md - Spacing.xxs) },
  footnote: { ...Typography.footnote },
  weekdayTarget: {
    height: 44,
    justifyContent: 'center',
  },
  weekday: {
    minWidth: 52,
    height: 32,
    borderRadius: Radius.medium,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.sm,
  },
  weekdayText: { ...Typography.subhead, fontWeight: '600' },
  chevron: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  addRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    minHeight: 44,
    paddingHorizontal: Spacing.lg,
  },
  addText: { ...Typography.body, fontWeight: '600' },
  hint: { ...Typography.footnote, marginTop: Spacing.sm, marginHorizontal: Spacing.lg },
  delete: { marginTop: Spacing.xxl },
});
