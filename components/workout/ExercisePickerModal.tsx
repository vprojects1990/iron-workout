import { useState, useMemo, useCallback, useEffect, useRef } from 'react';
import {
  StyleSheet,
  Pressable,
  TextInput,
  Modal,
  KeyboardAvoidingView,
  Platform,
  Keyboard,
  Alert,
  AccessibilityInfo,
  View as RNView,
  ScrollView,
  useWindowDimensions,
} from 'react-native';
import { FlashList, type FlashListRef } from '@shopify/flash-list';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  withTiming,
  useReducedMotion,
  runOnJS,
} from 'react-native-reanimated';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from '@/utils/feedback';
import { Text, View, useColors } from '@/components/Themed';
import { SheetHeader } from '@/components/ui/SheetHeader';
import { Badge } from '@/components/ui/Badge';
import { Chip } from '@/components/ui/Chip';
import {
  useAllExercises,
  createCustomExercise,
  CustomExerciseError,
  type PickerExercise,
} from '@/hooks/useWorkoutTemplates';
import { Typography } from '@/constants/Typography';
import { Spacing, Radius, Layout } from '@/constants/Spacing';
import { EQUIPMENT_LABELS, MUSCLE_LABELS } from '@/constants/Labels';
import {
  MAX_EXERCISE_NAME,
  cleanName,
  findNameMatches,
  labelFor,
  titleCase,
  validateCustomExercise,
  type ExerciseLike,
} from '@/utils/customExercise';
import { logError } from '@/utils/errorLog';
import { alternatives } from '@/utils/substitutions';
import { activeGym, gearChoice, gearLabels } from '@/utils/equipment';
import { getPreferences } from '@/utils/personalisation';
import { readFavourites, readPerformance, saveFavourite } from '@/db/exerciseLibrary';
import { indexExercises } from '@/utils/exerciseSearch';
import { fetchRecentExerciseIds } from '@/db/queries';
import { CreateExerciseForm, type ExistingNotice } from './CreateExerciseForm';

export { EQUIPMENT_LABELS, MUSCLE_LABELS } from '@/constants/Labels';

type SelectedExercise = { id: string; name: string; equipment: string; primaryMuscle: string };

type SectionHeader = { type: 'header'; muscle: string; title?: string };
/** `recent`: a copy in the Recent group (the same exercise is also in its muscle group). */
type ExerciseItem = { type: 'exercise'; match?: string; recent?: boolean } & PickerExercise;

/** How many exercises the Recent group shows. */
export const RECENT_COUNT = 8;
type CreateItem = { type: 'create'; name: string };
type EmptyItem = { type: 'empty'; text: string };
type ListItem = SectionHeader | ExerciseItem | CreateItem | EmptyItem;

const MUSCLE_ORDER = Object.keys(MUSCLE_LABELS);
/** Muscles outside MUSCLE_LABELS only come from restored backups; cap their chips so a crafted file can't flood the row. */
const MAX_OTHER_MUSCLES = 20;

/** The muscles that have exercises: known ones in MUSCLE_LABELS order, then any others A to Z. */
export function muscleFilterOptions(exercises: Array<{ primaryMuscle: string }>): string[] {
  const present = new Set(exercises.map(ex => ex.primaryMuscle));
  const known = MUSCLE_ORDER.filter(m => present.has(m));
  const others = [...present]
    .filter(m => !Object.prototype.hasOwnProperty.call(MUSCLE_LABELS, m))
    .sort((a, b) => a.localeCompare(b))
    .slice(0, MAX_OTHER_MUSCLES);
  return [...known, ...others];
}

type ExercisePickerModalProps = {
  visible: boolean;
  onClose: () => void;
  onSelect: (exercise: SelectedExercise) => void;
  /** Sheet title; "Add Exercise" by default. */
  title?: string;
  /** Start the muscle filter on this exercise's muscle (when replacing it). */
  occupied?: string[];
  swapControls?: React.ReactNode;
  similarTo?: string | null;
};

/** Critically damped: settles without overshoot, since nothing was flicked. */
const SLIDE_SPRING = { duration: 350, dampingRatio: 1 };
const FADE = { duration: 200 };
const EDGE_WIDTH = 28;

export function ExercisePickerModal({ visible, onClose, onSelect, title = 'Add Exercise', similarTo = null, occupied, swapControls }: ExercisePickerModalProps) {
  const colors = useColors();
  const { width } = useWindowDimensions();
  const reduceMotion = useReducedMotion();
  const { exercises: library, loading, refetch, addLocal } = useAllExercises();

  const [searchQuery, setSearchQuery] = useState('');
  const [favourites, setFavourites] = useState<Set<string>>(new Set());
  const [performance, setPerformance] = useState<Map<string, string>>(new Map());
  const [scope, setScope] = useState<'Library' | 'Favourites' | 'Recent'>('Library');
  const [gear, setGear] = useState<string | null>(null);
  const data = similarTo ? getPreferences().equipment : undefined;
  const gym = activeGym(data);
  const allExercises = useMemo(() => data ? library.map(ex => ({
    ...ex, equipment: gearChoice(data, ex.id)?.type ?? ex.equipment,
  })) : library, [library, data]);
  const [gymOnly, setGymOnly] = useState(true);
  const [gearOpen, setGearOpen] = useState(false);
  const [muscleFilter, setMuscleFilter] = useState<string | null>(null);
  // Exercises logged most recently, newest first (read each time the sheet opens)
  const [recentIds, setRecentIds] = useState<string[]>([]);
  const [mode, setMode] = useState<'browse' | 'create'>('browse');
  const [name, setName] = useState('');
  const [nameError, setNameError] = useState<string | null>(null);
  const [primaryMuscle, setPrimaryMuscle] = useState<string | null>(null);
  const [equipment, setEquipment] = useState<string | null>(null);
  const nameRef = useRef<TextInput>(null);
  const listRef = useRef<FlashListRef<ListItem>>(null);
  // The insert is synchronous; this only stops a double tap creating (or alerting) twice
  const creatingRef = useRef(false);

  // 0 = browsing, 1 = creating. One value drives both views so Back can reverse mid-slide.
  const progress = useSharedValue(0);
  // Where the views should rest (mirrors `mode` on the UI thread) and where a swipe began
  const restAt = useSharedValue(0);
  const swipeStart = useSharedValue(1);

  const resetAll = useCallback(() => {
    setSearchQuery('');
    setScope('Library');
    setGear(null);
    setGearOpen(false);
    setMuscleFilter(null);
    setMode('browse');
    setName('');
    setNameError(null);
    setPrimaryMuscle(null);
    setEquipment(null);
    creatingRef.current = false;
    restAt.value = 0;
    progress.value = 0;
  }, [progress, restAt]);

  // Start fresh each time the sheet opens (resetting on close would show the reset
  // while the sheet slides away), and pick up exercises created or restored elsewhere
  const wasVisible = useRef(false);
  const pendingReplacement = useRef<string | null>(null);
  useEffect(() => {
    const opened = visible && !wasVisible.current;
    wasVisible.current = visible;
    if (!opened) return;
    resetAll();
    setGymOnly(true);
    pendingReplacement.current = similarTo;
    try {
      setFavourites(readFavourites());
    } catch (error) {
      logError('load-favourites', error);
      setFavourites(new Set());
    }
    try {
      setRecentIds(fetchRecentExerciseIds(RECENT_COUNT));
    } catch (e) {
      // The picker works without it
      logError('recent-exercises', e);
      setRecentIds([]);
    }
    void refetch();
  }, [visible, resetAll, refetch, similarTo]);

  useEffect(() => {
    if (!visible || !pendingReplacement.current) return;
    const original = allExercises.find(ex => ex.id === pendingReplacement.current);
    if (original) {
      setMuscleFilter(original.primaryMuscle);
      pendingReplacement.current = null;
    }
  }, [allExercises, visible, similarTo]);

  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    setPerformance(new Map());
    void readPerformance().then(rows => {
      if (!cancelled) setPerformance(rows);
    }).catch(error => logError('picker-performance', error));
    return () => { cancelled = true; };
  }, [visible]);

  const toggleFavourite = useCallback((id: string, next: boolean) => {
    try {
      saveFavourite(id, next);
      setFavourites(prev => {
        const updated = new Set(prev);
        if (next) updated.add(id);
        else updated.delete(id);
        return updated;
      });
      void Haptics.selectionAsync();
    } catch (error) {
      logError('save-favourite', error);
      Alert.alert('Couldn’t save favourite', 'Please try again.');
    }
  }, []);
  const search = useMemo(() => indexExercises(allExercises), [allExercises]);
  const query = cleanName(searchQuery);
  const results = useMemo(() => search(query), [search, query]);
  const gearOptions = useMemo(() => [...new Set(allExercises.map(ex => ex.equipment))].sort().slice(0, 25), [allExercises]);

  const muscleOptions = useMemo(() => muscleFilterOptions(allExercises), [allExercises]);
  // A filter for a muscle that's no longer in the list (e.g. after a restore) is ignored
  const activeFilter = muscleFilter !== null && allExercises.some(ex => ex.primaryMuscle === muscleFilter) ? muscleFilter : null;

  // A new filter starts at the top, not part-way down a now shorter list
  useEffect(() => {
    listRef.current?.scrollToOffset({ offset: 0, animated: false });
  }, [activeFilter, gear, query, scope, gymOnly]);

  const listData = useMemo<ListItem[]>(() => {
    const q = query.toLowerCase();
    const filtered = results.filter(ex =>
      ex.id !== similarTo && (!activeFilter || ex.primaryMuscle === activeFilter) &&
      (!gear || gear === ex.equipment) && (scope !== 'Favourites' || favourites.has(ex.id)) &&
      (scope !== 'Recent' || recentIds.includes(ex.id))
    );
    const source = similarTo && allExercises.find(e => e.id === similarTo);
    if (source) {
      const ranked = alternatives(source, filtered, occupied ?? [], gymOnly ? gym?.available : undefined);
      const rows: ListItem[] = ranked.map(item => ({ ...item, type: 'exercise' }));
      if (!rows.length) rows.push({ type: 'empty', text: 'No alternatives here. Try another muscle or equipment filter.' });
      if (scope === 'Library') rows.push({ type: 'create', name: query });
      return rows;
    }
    if (scope === 'Recent') {
      return filtered.length
        ? filtered.sort((a, b) => recentIds.indexOf(a.id) - recentIds.indexOf(b.id)).map(ex => ({ ...ex, type: 'exercise' as const }))
        : [{ type: 'empty', text: 'No recent exercises match. Try another filter or log a workout.' }];
    }
    if (!filtered.length && scope === 'Favourites') {
      return [{ type: 'empty', text: favourites.size ? 'No favourites match these filters.' : 'Tap a star in Library to save an exercise here.' }];
    }

    // A Map, not an object: a restored backup can hold any muscle string (even "toString")
    const grouped = new Map<string, PickerExercise[]>();
    for (const ex of filtered) {
      const group = grouped.get(ex.primaryMuscle);
      if (group) group.push(ex);
      else grouped.set(ex.primaryMuscle, [ex]);
    }

    const items: ListItem[] = [];
    if (!q && scope === 'Library') items.push({ type: 'create', name: '' });
    // Recent first, when just browsing
    if (!q && !gear && activeFilter === null && scope === 'Library') {
      const byId = new Map(filtered.map(ex => [ex.id, ex]));
      const recent = recentIds.map(id => byId.get(id)).filter((ex): ex is PickerExercise => !!ex);
      if (recent.length > 0) {
        items.push({ type: 'header', muscle: 'recent', title: 'Recent' });
        for (const ex of recent) items.push({ type: 'exercise', recent: true, ...ex });
      }
    }
    if (filtered.length === 0 && activeFilter !== null) {
      const muscle = labelFor(MUSCLE_LABELS, activeFilter).toLowerCase();
      items.push({ type: 'empty', text: q ? `No ${muscle} exercises match “${query}”` : `No ${muscle} exercises` });
    }
    if (!filtered.length && !activeFilter) items.push({ type: 'empty', text: 'No exercises match. Try another search or create your own.' });
    for (const [muscle, exercises] of grouped) {
      items.push({ type: 'header', muscle });
      for (const ex of exercises) items.push({ type: 'exercise', ...ex });
    }
    // Offered even for an exact match: the same name with other equipment is allowed,
    // and the form points at the existing one with "Use it"
    if (q && scope === 'Library') items.push({ type: 'create', name: query });
    return items;
  }, [results, query, activeFilter, recentIds, gear, scope, favourites, similarTo, gymOnly, gym, allExercises, occupied]);

  const handleClose = () => {
    Keyboard.dismiss();
    onClose();
  };

  const handleSelect = useCallback(
    (exercise: SelectedExercise) => {
      onSelect({
        id: exercise.id,
        name: exercise.name,
        equipment: library.find(ex => ex.id === exercise.id)?.equipment ?? exercise.equipment,
        primaryMuscle: exercise.primaryMuscle,
      });
    },
    [onSelect, library]
  );

  const slideTo = useCallback(
    (target: 0 | 1, velocity = 0) => {
      progress.value = reduceMotion ? withTiming(target, FADE) : withSpring(target, { ...SLIDE_SPRING, velocity });
    },
    [progress, reduceMotion]
  );

  const openCreate = useCallback(
    (prefill: string) => {
      setName(titleCase(prefill).substring(0, MAX_EXERCISE_NAME));
      // Browsing one muscle: the new exercise most likely works it too (only a muscle the form offers)
      setPrimaryMuscle(activeFilter !== null && Object.prototype.hasOwnProperty.call(MUSCLE_LABELS, activeFilter) ? activeFilter : null);
      setEquipment(gear && Object.prototype.hasOwnProperty.call(EQUIPMENT_LABELS, gear) ? gear : null);
      setNameError(null);
      setMode('create');
      restAt.value = 1;
      slideTo(1);
      // Next frame, once the create view is no longer hidden from accessibility
      if (prefill) Keyboard.dismiss();
      else requestAnimationFrame(() => nameRef.current?.focus());
    },
    [slideTo, restAt, activeFilter, gear]
  );

  const goBack = useCallback(() => {
    Keyboard.dismiss();
    setMode('browse');
    restAt.value = 0;
    slideTo(0);
  }, [slideTo, restAt]);

  const finishSwipeBack = useCallback(() => {
    Keyboard.dismiss();
    setMode('browse');
  }, []);

  // Edge swipe back: the view follows the finger 1:1 from wherever it was (even mid-slide);
  // on release the direction decides, and the finger's speed is handed to the spring
  const edgeSwipe = useMemo(
    () =>
      Gesture.Pan()
        .enabled(mode === 'create' && !reduceMotion)
        .hitSlop({ left: 0, width: EDGE_WIDTH })
        .activeOffsetX(10)
        .failOffsetY([-15, 15])
        .onStart(() => {
          swipeStart.value = progress.value;
        })
        .onUpdate(e => {
          progress.value = Math.min(1, Math.max(0, swipeStart.value - e.translationX / width));
        })
        .onEnd(e => {
          const back = e.velocityX > 50 || (Math.abs(e.velocityX) <= 50 && progress.value < 0.5);
          // A Back tap during the swipe already set the rest point to browse: never spring
          // back to a create view that no longer takes touches
          if (back) restAt.value = 0;
          progress.value = withSpring(restAt.value, { ...SLIDE_SPRING, velocity: -e.velocityX / width });
          if (back) runOnJS(finishSwipeBack)();
        }),
    [mode, reduceMotion, width, progress, swipeStart, restAt, finishSwipeBack]
  );

  const browseStyle = useAnimatedStyle(() =>
    reduceMotion
      ? { opacity: 1 - progress.value }
      : { transform: [{ translateX: -progress.value * width * 0.3 }] }
  );
  const createStyle = useAnimatedStyle(() =>
    reduceMotion
      ? { opacity: progress.value }
      : { transform: [{ translateX: (1 - progress.value) * width }] }
  );

  // Duplicate / already-exists notice, recomputed on every keystroke (in-memory, ~200 rows)
  const nameMatches = useMemo(() => mode === 'create' ? findNameMatches(name, allExercises) : [], [mode, name, allExercises]);
  const notice: ExistingNotice = useMemo(() => {
    if (nameMatches.length === 0) return null;
    if (equipment) {
      const match = nameMatches.find(m => m.equipment === equipment);
      return match ? { kind: 'duplicate', match } : null;
    }
    return { kind: 'exists', matches: nameMatches };
  }, [nameMatches, equipment]);

  const valid = mode === 'create' && validateCustomExercise({ name, primaryMuscle, equipment }, allExercises).ok;

  const handleCreate = () => {
    if (!valid || creatingRef.current) return;
    creatingRef.current = true;
    try {
      const created = createCustomExercise({ name, primaryMuscle, equipment });
      addLocal(created);
      void refetch();
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      Keyboard.dismiss();
      handleSelect(created);
    } catch (e) {
      creatingRef.current = false;
      if (e instanceof CustomExerciseError) {
        // A rule on the name: say it under the name field
        setNameError(e.message);
        AccessibilityInfo.announceForAccessibility(e.message);
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      } else {
        logError('create-exercise', e);
        Alert.alert('Couldn’t save the exercise', 'Please try again.');
      }
    }
  };

  // The screen that opened the picker gives its own light haptic for any selection
  const handleUseExisting = (exercise: ExerciseLike) => {
    Keyboard.dismiss();
    handleSelect(exercise);
  };

  const renderItem = useCallback(
    ({ item }: { item: ListItem }) => {
      if (item.type === 'header') {
        return (
          <RNView style={styles.sectionHeader}>
            <Text style={[styles.muscleTitle, { color: colors.textTertiary }]}>
              {item.title ?? labelFor(MUSCLE_LABELS, item.muscle)}
            </Text>
          </RNView>
        );
      }
      if (item.type === 'empty') {
        return <Text style={[styles.emptyText, { color: colors.textTertiary }]}>{item.text}</Text>;
      }
      if (item.type === 'create') {
        const label = item.name ? `Create “${item.name}”` : 'Create Exercise';
        return (
          <Pressable
            style={({ pressed }) => [
              styles.createRow,
              { borderBottomColor: colors.separator },
              pressed && { backgroundColor: colors.fillPrimary },
            ]}
            onPress={() => openCreate(item.name)}
            accessibilityRole="button"
            accessibilityLabel={item.name ? `Create exercise named ${item.name}` : 'Create exercise'}
          >
            <Ionicons name="add-circle-outline" size={22} color={colors.tint} />
            <Text style={[styles.createText, { color: colors.tint }]} numberOfLines={1}>
              {label}
            </Text>
          </Pressable>
        );
      }
      const favourite = favourites.has(item.id);
      const last = performance.get(item.id);
      const equipmentLabel = labelFor(gearLabels, item.equipment);
      const label = item.name + ', ' + equipmentLabel + (item.isCustom ? ', custom' : '');
      return (
        <RNView style={[styles.exerciseItem, { borderBottomColor: colors.separator }]}>
          <Pressable style={({ pressed }) => [styles.pick, pressed && { backgroundColor: colors.fillPrimary }]}
            onPress={() => handleSelect(item)} accessibilityRole="button" accessibilityLabel={label}
            accessibilityHint={[item.match, last && 'Last session, top set ' + last].filter(Boolean).join('. ') || undefined}>
            <Text style={[styles.exerciseItemName, { color: colors.text }]} numberOfLines={2}>{item.name}</Text>
            <RNView style={styles.itemMeta}>
              {item.isCustom && <Badge label="Custom" size="sm" />}
              <Text style={[styles.exerciseItemEquipment, { color: colors.textSecondary }]}>{equipmentLabel}</Text>
              {item.match && <Text style={[Typography.footnote, { color: colors.tint }]}>{item.match}</Text>}
              {!!last && <Text style={[Typography.footnote, { color: colors.successText }]}>Last · {last}</Text>}
            </RNView>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityState={{ selected: favourite }}
            accessibilityLabel={(favourite ? 'Unfavourite ' : 'Favourite ') + label}
            onPress={() => toggleFavourite(item.id, !favourite)} style={styles.star}>
            <Ionicons name={favourite ? 'star' : 'star-outline'} size={21} color={favourite ? colors.tint : colors.textSecondary} />
          </Pressable>
        </RNView>
      );
    },
    [colors, handleSelect, openCreate, favourites, performance, toggleFavourite]
  );

  const creating = mode === 'create';

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={handleClose}>
      <GestureHandlerRootView style={styles.flex}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.flex}>
          <View style={[styles.container, { backgroundColor: colors.background }]}>
            {/* Browse */}
            <Animated.View
              style={[styles.layer, { backgroundColor: colors.background }, browseStyle]}
              pointerEvents={creating ? 'none' : 'auto'}
              accessibilityElementsHidden={creating}
              importantForAccessibility={creating ? 'no-hide-descendants' : 'auto'}
            >
              <SheetHeader title={title} left={{ label: 'Cancel', onPress: handleClose }}
                right={gear || activeFilter || query || scope !== 'Library' ? { label: 'Clear', onPress: resetAll } : undefined} />

              {similarTo && swapControls}
              {similarTo && gym?.available && (
                <Pressable accessibilityRole="switch" accessibilityState={{ checked: gymOnly }}
                  accessibilityLabel="Use gym equipment" onPress={() => setGymOnly(!gymOnly)}
                  style={{ flexDirection: 'row', paddingHorizontal: 16, alignItems: 'center', minHeight: 44 }}>
                  <Text numberOfLines={1} style={[Typography.subhead, { flex: 1 }]}>{gym.name} equipment</Text>
                  <Text style={[Typography.subhead, { color: colors.tint }]}>{gymOnly ? 'Gym only ✓' : 'All equipment'}</Text>
                </Pressable>
              )}
              <RNView style={styles.searchContainer}>
                <Ionicons name="search" size={20} color={colors.textTertiary} style={styles.searchIcon} />
                <TextInput
                  style={[styles.searchInput, { backgroundColor: colors.inputBackground, color: colors.text }]}
                  placeholder="Search exercises..."
                  placeholderTextColor={colors.textTertiary}
                  value={searchQuery}
                  onChangeText={setSearchQuery}
                  accessibilityLabel="Search exercises"
                  clearButtonMode="while-editing"
                  autoCorrect={false}
                  returnKeyType="search"
                />
              </RNView>

              <RNView style={styles.tools}>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled"
                  style={{ flexGrow: 1, flexShrink: 1 }} contentContainerStyle={{ gap: Spacing.lg }}>
                  {(['Library', 'Favourites', 'Recent'] as const).map(option => (
                    <Pressable key={option} accessibilityRole="button" accessibilityState={{ selected: scope === option }}
                      accessibilityLabel={option === 'Recent' ? 'Recently used' : option}
                      style={[styles.tool, { borderBottomWidth: 2, borderColor: scope === option ? colors.tint : 'transparent' }]}
                      onPress={() => setScope(option)}>
                      <Text style={[Typography.subhead, { fontWeight: '600', color: scope === option ? colors.tint : colors.textSecondary }]}>
                        {option === 'Recent' ? 'Recent lifts' : option}
                      </Text>
                    </Pressable>
                  ))}
                </ScrollView>
                <Pressable style={styles.star} accessibilityRole="button" accessibilityLabel="Equipment filters"
                  accessibilityState={{ expanded: gearOpen }} onPress={() => setGearOpen(!gearOpen)}>
                  <Ionicons name="options-outline" size={23} color={gear || gearOpen ? colors.tint : colors.text} />
                </Pressable>
              </RNView>
              {gearOpen && (
                <ScrollView keyboardShouldPersistTaps="handled"
                  style={[styles.filterScroll, { maxHeight: 165 }]}
                  contentContainerStyle={[styles.filterRow, { flexDirection: 'row', flexWrap: 'wrap' }]}
                  accessibilityRole="radiogroup" accessibilityLabel="Filter by equipment">
                  <Chip label="Any equipment" selected={!gear} onPress={() => { setGear(null); setGearOpen(false); }} />
                  {gearOptions.map(key => <Chip key={key} label={labelFor(gearLabels, key)}
                    selected={gear === key} onPress={() => { setGear(gear === key ? null : key); setGearOpen(false); }} />)}
                </ScrollView>
              )}
              {!gearOpen && gear && (
                <Pressable accessibilityRole="button" accessibilityLabel={'Remove equipment filter ' + labelFor(gearLabels, gear)}
                  style={[styles.gearTag, { backgroundColor: colors.fillPrimary }]} onPress={() => setGear(null)}>
                  <Ionicons name="barbell-outline" size={18} color={colors.tint} />
                  <Text style={[Typography.subhead, { flex: 1, color: colors.text }]}>{labelFor(gearLabels, gear)}</Text>
                  <Ionicons name="close-circle" size={18} color={colors.textSecondary} />
                </Pressable>
              )}
              {muscleOptions.length > 1 ? (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  keyboardShouldPersistTaps="handled"
                  key={activeFilter ?? 'all'}
                  style={styles.filterScroll}
                  contentContainerStyle={styles.filterRow}
                  accessibilityRole="radiogroup"
                  accessibilityLabel="Filter by muscle"
                >
                  <Chip label="All" selected={activeFilter === null} onPress={() => setMuscleFilter(null)} />
                  {(activeFilter ? [activeFilter, ...muscleOptions.filter(m => m !== activeFilter)] : muscleOptions).map(muscle => (
                    <Chip
                      key={muscle}
                      label={labelFor(MUSCLE_LABELS, muscle)}
                      selected={activeFilter === muscle}
                      // Tapping the chosen muscle again goes back to all
                      onPress={() => setMuscleFilter(current => (current === muscle ? null : muscle))}
                    />
                  ))}
                </ScrollView>
              ) : null}

              {loading ? (
                <Text style={[styles.loadingText, { color: colors.textTertiary }]}>Loading exercises...</Text>
              ) : (
                <FlashList
                  key={similarTo ? JSON.stringify([similarTo, gymOnly, gear, scope, activeFilter, query]) : 'library'}
                  ref={listRef}
                  data={listData}
                  extraData={performance}
                  renderItem={renderItem}
                  getItemType={item => item.type}
                  keyExtractor={item =>
                    item.type === 'header'
                      ? `header-${item.title ? 'recent' : 'muscle'}-${item.muscle}`
                      : item.type === 'create' || item.type === 'empty'
                        ? item.type
                        : `${item.recent ? 'recent' : 'all'}-${item.id}`
                  }
                  keyboardShouldPersistTaps="handled"
                  keyboardDismissMode="on-drag"
                />
              )}
            </Animated.View>

            {/* Create */}
            <GestureDetector gesture={edgeSwipe}>
              <Animated.View
                style={[styles.layer, { backgroundColor: colors.background }, createStyle]}
                pointerEvents={creating ? 'auto' : 'none'}
                accessibilityElementsHidden={!creating}
                importantForAccessibility={creating ? 'auto' : 'no-hide-descendants'}
                accessibilityViewIsModal={creating}
              >
                <SheetHeader
                  title="New Exercise"
                  left={{ label: 'Back', back: true, onPress: goBack, accessibilityLabel: 'Back to exercises' }}
                  right={{ label: 'Create', onPress: handleCreate, disabled: !valid, emphasis: true }}
                />
                <CreateExerciseForm
                  ref={nameRef}
                  name={name}
                  primaryMuscle={primaryMuscle}
                  equipment={equipment}
                  notice={notice}
                  onChangeName={n => {
                    setName(n);
                    setNameError(null);
                  }}
                  nameError={nameError}
                  onChangeMuscle={setPrimaryMuscle}
                  onChangeEquipment={setEquipment}
                  onUseExisting={handleUseExisting}
                />
              </Animated.View>
            </GestureDetector>
          </View>
        </KeyboardAvoidingView>
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  container: {
    flex: 1,
    overflow: 'hidden',
  },
  layer: {
    ...StyleSheet.absoluteFillObject,
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: Spacing.lg,
    marginTop: Spacing.sm,
  },
  filterScroll: {
    flexGrow: 0,
  },
  filterRow: {
    gap: Spacing.sm,
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.md,
  },
  emptyText: {
    ...Typography.body,
    textAlign: 'center',
    padding: Spacing.xl,
  },
  searchIcon: {
    position: 'absolute',
    left: Spacing.md,
    zIndex: 1,
  },
  searchInput: {
    flex: 1,
    padding: Spacing.md,
    paddingLeft: 44,
    borderRadius: Radius.medium,
    ...Typography.body,
  },
  loadingText: {
    textAlign: 'center',
    padding: Spacing.xl,
    ...Typography.body,
  },
  sectionHeader: {},
  muscleTitle: {
    ...Typography.footnote,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
  },
  createRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    minHeight: Layout.listItemMinHeight,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  createText: {
    ...Typography.body,
    fontWeight: '600',
    flexShrink: 1,
  },
  gearTag: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, minHeight: 44, marginHorizontal: Spacing.lg,
    paddingHorizontal: Spacing.md, borderRadius: Radius.medium, marginBottom: Spacing.sm },
  tools: { marginBottom: Spacing.sm, flexDirection: 'row', alignItems: 'center', paddingLeft: Spacing.lg, paddingRight: Spacing.xs },
  tool: { minHeight: 44, justifyContent: 'center' },
  star: { width: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  pick: { flex: 1, paddingLeft: Spacing.lg, paddingVertical: Spacing.md, gap: Spacing.xs },
  exerciseItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingRight: Spacing.xs,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  exerciseItemName: {
    ...Typography.body,
    flexShrink: 1,
  },
  itemMeta: {
    flexWrap: 'wrap',
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  exerciseItemEquipment: {
    ...Typography.footnote,
  },
});
