import { durations, matchesHistory, type Duration } from '@/utils/historyTools';
import { stripDayPrefix } from '@/utils/nextWorkout';
import { StyleSheet, TextInput, Pressable, ActivityIndicator, Alert, ScrollView, View as RNView } from 'react-native';
import { PRTag } from '@/components/ui/PRTag';
import { FlashList } from '@shopify/flash-list';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text, View, useColors } from '@/components/Themed';
import { useWorkoutHistory, WorkoutHistoryItem, useWorkoutDetails, useHistoryMutations } from '@/hooks/useWorkoutHistory';
import { useWorkoutDashboard } from '@/hooks/useWorkoutDashboard';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSettings, convertWeight, WeightUnit } from '@/hooks/useSettings';
import { Ionicons } from '@expo/vector-icons';
import { IconSwap } from '@/components/ui/IconSwap';
import { Button, SwipeableRow, Skeleton, Bone, CardBones } from '@/components/ui';
import { Chip } from '@/components/ui/Chip';
import { splitFilterOptions, workoutKey } from '@/utils/historyRecords';
import { useWorkoutSplits } from '@/hooks/useWorkoutTemplates';
import { Typography, TextStyles } from '@/constants/Typography';
import { Spacing, Radius, Layout } from '@/constants/Spacing';
import { haptics } from '@/utils/haptics';
import { EQUIPMENT_LABELS } from '@/constants/Labels';
import { getStartOfWeek, formatDuration } from '@/utils/dates';
import { groupSessionsByWeek, formatSessionDate } from '@/components/history/groupSessionsByWeek';
import { logError } from '@/utils/errorLog';
import { setLabels } from '@/utils/previousSets';
import { effortLabel } from '@/constants/Training';
import { DateRangeSheet } from '@/components/history/DateRangeSheet';
import { rangeBounds, inRange, rangeLabel, rangePhrase, type DateRange } from '@/utils/historyRange';
import { useAppState } from '@/hooks/useAppState';

/** A weight in the display unit, without stray decimals (lbs are stored to 3 decimals of kg). */
function shownWeight(kg: number, unit: WeightUnit): number {
  return Math.round(convertWeight(kg, unit) * 100) / 100;
}

export function SessionCard({
  item,
  unit,
  expanded,
  onDelete,
  onToggle,
  refreshKey,
}: {
  item: WorkoutHistoryItem;
  unit: WeightUnit;
  expanded: boolean;
  onDelete?: () => void;
  onToggle: () => void;
  /** Changes each time History regains focus, so sets edited elsewhere show up. */
  refreshKey: number;
}) {
  const colors = useColors();
  const router = useRouter();
  const { details, loading } = useWorkoutDetails(expanded ? item.id : null, refreshKey);

  return (
    <RNView style={[styles.card, { backgroundColor: colors.card, borderColor: colors.separator }]}>
      <Pressable
        style={({ pressed }) => [styles.cardHeader, pressed && { backgroundColor: colors.fillPrimary }]}
        onPress={() => {
          haptics.selection();
          onToggle();
        }}
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        accessibilityLabel={`${item.templateName}${item.prCount > 0 ? `, ${item.prCount} ${item.prCount === 1 ? 'personal record' : 'personal records'}` : ''}, ${formatSessionDate(item.completedAt)}, ${item.durationSeconds > 0 ? `${formatDuration(item.durationSeconds)}, ` : ''}${item.exerciseCount} exercises, ${item.totalSets} sets, ${Math.round(convertWeight(item.totalVolume ?? 0, unit))} ${unit}`}
      >
        <RNView style={styles.cardTitleBlock}>
          <Text style={[styles.cardMeta, { color: colors.textSecondary }]}>
            {formatSessionDate(item.completedAt)}{item.durationSeconds > 0 ? ' · ' + formatDuration(item.durationSeconds) : ''}
          </Text>
          <RNView style={styles.cardTitleRow}>
            <Text style={[styles.cardTitle, { color: colors.text }]} numberOfLines={2}>{stripDayPrefix(item.templateName)}</Text>
            {item.prCount > 0 && <PRTag count={item.prCount} />}
          </RNView>
          <Text style={[styles.cardMeta, { color: colors.textSecondary }]}>
            {item.exerciseCount} exercises · {item.totalSets} sets · {Math.round(convertWeight(item.totalVolume ?? 0, unit)).toLocaleString()} {unit}
          </Text>
        </RNView>
        <IconSwap name={expanded ? 'chevron-up' : 'chevron-down'} size={18} color={colors.textTertiary} />
      </Pressable>

      {expanded && (
        <RNView style={[styles.details, { borderTopColor: colors.separator }]}>
          {loading ? (
            <ActivityIndicator size="small" color={colors.textSecondary} style={styles.detailsLoading} />
          ) : (
            details.map((exercise, index) => {
              const equipment = EQUIPMENT_LABELS[exercise.equipment as keyof typeof EQUIPMENT_LABELS] ?? exercise.equipment;
              const labels = setLabels(exercise.sets);
              const sets = exercise.sets
                .map(
                  (s, i) =>
                    `${s.isWarmup ? 'Warm-up' : `Set ${labels[i]}`}: ${shownWeight(s.weight, unit)} ${unit} for ${s.reps}${
                      effortLabel(s.rir) && !s.isWarmup ? `, ${effortLabel(s.rir)}` : ''
                    }${s.isPR ? ', personal record' : ''}`
                )
                .join('. ');
              return (
                // Inset hairline between exercises (grouped-list style); the first sits under the header's line
                <Pressable
                  accessibilityRole="button"
                  accessibilityHint="Open exercise history"
                  onPress={() => router.push({ pathname: '/exercise/[id]', params: { id: exercise.exerciseId, source: 'history' } })}
                  key={exercise.exerciseId}
                  style={[styles.exercise, index > 0 && [styles.divider, { borderTopColor: colors.separator }]]}
                  accessible
                  accessibilityLabel={`${exercise.name}${exercise.isPR ? ', personal record' : ''}, ${equipment}. ${sets}`}
                  testID="history-exercise"
                >
                  <RNView style={styles.exerciseHeader}>
                    <Text style={[styles.exerciseName, { color: colors.text }]} numberOfLines={2}>{exercise.name}</Text>
                    <Text style={[styles.exerciseMeta, { color: colors.textTertiary }]} numberOfLines={1}>{equipment}</Text>
                    <Ionicons name="chevron-forward" size={14} color={colors.textSecondary} />
                  </RNView>
                  <RNView style={styles.setList}>
                    <RNView style={styles.setRow}>
                      {['Set', 'Weight (' + unit + ')', 'Reps', 'Effort'].map((title, i) => (
                        <Text key={title} maxFontSizeMultiplier={Layout.maxLabelFontScale}
                          style={[Typography.footnote, { flex: i === 1 ? 1.5 : 1, color: colors.textSecondary }]}>{title}</Text>
                      ))}
                    </RNView>
                    {exercise.sets.map((set, i) => {
                      const color = set.isPR ? colors.successText : set.isWarmup ? colors.textSecondary : colors.text;
                      const cells = [set.isWarmup ? 'Warm-up' : labels[i], shownWeight(set.weight, unit), set.reps,
                        set.isWarmup ? '—' : effortLabel(set.rir) || '—'];
                      return (
                        <RNView key={i} style={styles.setRow} testID={set.isPR ? 'history-pr-set' : undefined}>
                          {cells.map((value, column) => (
                            <Text key={column} maxFontSizeMultiplier={Layout.maxNumericFontScale}
                              style={[styles.sets, (column === 0 || column === 3) && Typography.footnote,
                                { color, flex: column === 1 ? 1.5 : 1 }]}>
                              {value}{column === 0 && set.isPR ? ' PR' : ''}
                            </Text>
                          ))}
                        </RNView>
                      );
                    })}
                  </RNView>
                </Pressable>
              );
            })
          )}
          {!loading && details.length > 0 ? (
            <>
              <RNView style={[styles.divider, styles.editRow, { borderTopColor: colors.separator }]}>
                {(['Compare', 'Repeat Workout'] as const).map(label => (
                  <Pressable key={label} accessibilityRole="button" accessibilityLabel={label} style={styles.editButton}
                    onPress={() => router.push({ pathname: '/history-action', params: { id: item.id, mode: label === 'Compare' ? 'compare' : 'repeat' } })}>
                    <Text style={[Typography.subhead, { color: colors.tint, fontWeight: '600' }]}>{label}</Text>
                  </Pressable>
                ))}
              </RNView>
              <RNView style={[styles.divider, styles.editRow, { borderTopColor: colors.separator }]} testID="history-edit-row">
                <Pressable
                  onPress={() => router.push({ pathname: '/workout/edit-session', params: { sessionId: item.id } })}
                  style={({ pressed }) => [styles.editButton, pressed && { backgroundColor: colors.fillPrimary }]}
                  accessibilityRole="button"
                  accessibilityLabel={`Edit sets for ${item.templateName}, ${formatSessionDate(item.completedAt)}`}
                >
                  <Ionicons name="create-outline" size={18} color={colors.tint} />
                  <Text style={[styles.editText, { color: colors.tint }]}>Edit Sets</Text>
                </Pressable>
                {onDelete && (
                  <Pressable accessibilityRole="button" accessibilityLabel="Delete workout" onPress={onDelete}
                    style={{ minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' }}>
                    <Ionicons name="trash-outline" size={20} color={colors.textSecondary} />
                  </Pressable>
                )}
              </RNView>
            </>
          ) : null}
        </RNView>
      )}
    </RNView>
  );
}

export default function HistoryScreen() {
  const colors = useColors();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { history, loading, error, refetch } = useWorkoutHistory();
  const { deleteWorkoutSession } = useHistoryMutations();
  const { refetch: refetchDashboard } = useWorkoutDashboard();
  const { settings, refetch: refetchSettings } = useSettings();
  const unit = settings.weightUnit as WeightUnit;

  // Filter by a split's workout ("Upper A", "Lower B"…); null is All. Other session names show under All only
  const { splits, refetch: refetchSplits } = useWorkoutSplits();
  const filterOptions = useMemo(() => splitFilterOptions(splits.flatMap(s => s.templates)), [splits]);
  const [filter, setFilter] = useState<string | null>(null);
  // Date range (null is All time); combines with the workout filter
  const [range, setRange] = useState<DateRange | null>(null);
  const [showRangeSheet, setShowRangeSheet] = useState(false);
  const filterKnown = filter !== null && filterOptions.some(o => o.key === filter);
  const activeFilter = filterKnown ? filter : null;
  const activeLabel = filterOptions.find(o => o.key === activeFilter)?.label ?? null;
  // A split workout that was renamed or deleted drops its filter
  useEffect(() => {
    if (filter !== null && (!filterKnown || (!loading && history.length === 0))) setFilter(null);
    if (range !== null && !loading && history.length === 0) setRange(null);
  }, [filter, filterKnown, loading, history.length, range]);
  const earliest = useMemo(
    () => history.reduce<Date | null>((m, h) => (m === null || h.completedAt < m ? h.completedAt : m), null),
    [history]
  );
  // Presets follow the calendar: recompute when the day changes (on focus or when the app returns)
  const [dayKey, setDayKey] = useState(() => new Date().setHours(0, 0, 0, 0));
  const refreshDay = useCallback(() => setDayKey(new Date().setHours(0, 0, 0, 0)), []);
  useAppState(refreshDay);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [records, setRecords] = useState(false);
  const [duration, setDuration] = useState<Duration>('Any');
  const advanced = [query.trim(), records && 'PRs', duration !== 'Any' && duration].filter(Boolean).join(' · ');
  const matching = useMemo(() => history.filter(h =>
    (!activeFilter || workoutKey(h.templateName) === activeFilter) && matchesHistory(h, query, records, duration)
  ), [history, activeFilter, query, records, duration]);
  const dates = useMemo(() => matching.map(h => h.completedAt), [matching]);
  const shown = useMemo(() => {
    if (!range) return matching;
    const bounds = rangeBounds(range, new Date(dayKey));
    return matching.filter(h => inRange(h.completedAt, bounds));
  }, [matching, range, dayKey]);
  const summaries = useMemo(() => {
    const now = new Date(dayKey);
    const periods = range ? [['Selected', shown] as const] :
      [ ['This week', getStartOfWeek(now)], ['This month', new Date(now.getFullYear(), now.getMonth(), 1)] ] as const;
    return periods.map(([label, source]) => {
      const rows = source instanceof Date ? matching.filter(h => h.completedAt >= source) : source;
      return { label, count: rows.length, sets: rows.reduce((n, h) => n + h.totalSets, 0),
        volume: rows.reduce((n, h) => n + h.totalVolume, 0) };
    });
  }, [matching, shown, dayKey, range]);
  // The most recent session starts open; others open on tap (several can be open).
  // Explicit choices are stored per session, so they survive the newest session changing.
  const [overrides, setOverrides] = useState<Map<string, boolean>>(new Map());
  const latestId = shown[0]?.id;
  const isExpanded = useCallback(
    (id: string) => overrides.get(id) ?? id === latestId,
    [overrides, latestId]
  );
  const toggle = useCallback(
    (id: string) => {
      setOverrides(prev => new Map(prev).set(id, !(prev.get(id) ?? id === latestId)));
    },
    [latestId]
  );

  const hasLoadedRef = useRef(false);
  if (!loading) hasLoadedRef.current = true;

  const [refreshKey, setRefreshKey] = useState(0);
  useFocusEffect(
    useCallback(() => {
      refetch();
      void refetchSettings();
      void refetchSplits();
      refreshDay();
      setRefreshKey(k => k + 1);
    }, [refetch, refetchSettings, refetchSplits, refreshDay])
  );

  const handleDelete = useCallback(
    (item: WorkoutHistoryItem) => {
      Alert.alert(
        `Delete ${item.templateName}?`,
        `This removes the ${formatSessionDate(item.completedAt)} session and its ${item.totalSets} sets from your history.`,
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Delete',
            style: 'destructive',
            onPress: async () => {
              try {
                await deleteWorkoutSession(item.id);
                refetch();
                refetchDashboard();
                // PRs of later workouts can change; refresh opened cards too
                setRefreshKey(k => k + 1);
              } catch (e) {
                logError('delete-session', e);
                Alert.alert('Couldn’t delete workout', 'Please try again.');
              }
            },
          },
        ]
      );
    },
    [deleteWorkoutSession, refetch, refetchDashboard]
  );

  const rows = useMemo(() => groupSessionsByWeek(shown, new Date()), [shown]);
  const extraData = useMemo(() => ({ overrides, unit, latestId }), [overrides, unit, latestId]);

  if (!hasLoadedRef.current) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        {/* Shaped like the screen: title, filters, a week of sessions */}
        <Skeleton style={[styles.skeleton, { paddingTop: insets.top + Spacing.sm }]}>
          <Bone width="45%" height={34} radius={Radius.small} />
          <Bone height={32} radius={Radius.medium} />
          <CardBones rows={1} />
          <CardBones rows={1} />
          <CardBones rows={1} />
        </Skeleton>
      </View>
    );
  }

  if (error) {
    return (
      <View style={[styles.centered, { backgroundColor: colors.background }]}>
        <Text style={[styles.emptyTitle, { color: colors.text }]}>Couldn’t load history</Text>
        <Button title="Try Again" variant="secondary" onPress={refetch} style={{ marginTop: Spacing.lg }} />
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      <FlashList
        data={rows}
        keyExtractor={row => (row.type === 'header' ? `h-${row.key}` : row.item.id)}
        getItemType={row => row.type}
        extraData={extraData}
        contentContainerStyle={{ ...styles.listContent, paddingTop: Spacing.sm }}
        ListHeaderComponent={
          <>
            <RNView style={styles.titleRow}>
              <Text style={[styles.title, { color: colors.text }]} accessibilityRole="header">History</Text>
              {history.length > 0 && (
                <Pressable accessibilityRole="button" accessibilityLabel="Filters" accessibilityState={{ expanded: filtersOpen }}
                  style={[styles.rangeButton, { marginLeft: 'auto' }]} onPress={() => setFiltersOpen(!filtersOpen)}>
                  <Ionicons name="options-outline" size={24} color={colors.tint} />
                </Pressable>
              )}
              {history.length > 0 ? (
                <Pressable
                  onPress={() => setShowRangeSheet(true)}
                  hitSlop={8}
                  style={({ pressed }) => [styles.rangeButton, pressed && { opacity: 0.5 }]}
                  accessibilityRole="button"
                  accessibilityLabel={range ? `Dates: ${rangeLabel(range, new Date())}` : 'Dates: all time'}
                  accessibilityHint="Choose which dates to show"
                >
                  <IconSwap name={range ? 'calendar' : 'calendar-outline'} size={24} color={colors.tint} />
                </Pressable>
              ) : null}
            </RNView>
            {filtersOpen && (
              <RNView style={{ gap: Spacing.sm, marginBottom: Spacing.md }}>
                <TextInput accessibilityLabel="Search exercises" placeholder="Search exercises" placeholderTextColor={colors.textSecondary}
                  value={query} onChangeText={setQuery} clearButtonMode="while-editing" returnKeyType="search"
                  style={[Typography.body, { color: colors.text, padding: Spacing.md, backgroundColor: colors.card, borderRadius: Radius.medium }]} />
                <Pressable accessibilityRole="switch" accessibilityState={{ checked: records }} accessibilityLabel="Personal records only"
                  style={[styles.titleRow, { minHeight: 44 }]} onPress={() => setRecords(!records)}>
                  <Text style={Typography.body}>Personal records only</Text>
                  <Ionicons name={records ? 'checkmark-circle' : 'ellipse-outline'} color={records ? colors.successText : colors.textSecondary} size={24} />
                </Pressable>
                <Text style={Typography.footnote}>Duration</Text>
                <RNView style={{ flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm }}>
                  {durations.map(option => <Chip key={option} label={option} selected={duration === option} onPress={() => setDuration(option)} />)}
                </RNView>
              </RNView>
            )}
            {!!(advanced || activeFilter || range) && (
              <RNView style={styles.titleRow}>
                <Text numberOfLines={2} style={[Typography.footnote, { flex: 1 }]}>{advanced || 'Filters applied'}</Text>
                <Pressable accessibilityRole="button" style={styles.editButton} onPress={() => {
                  setQuery(''); setRecords(false); setDuration('Any'); setFilter(null); setRange(null);
                }}><Text style={{ color: colors.tint }}>Clear all</Text></Pressable>
              </RNView>
            )}
            {history.length > 0 && (
              <RNView style={[styles.card, { backgroundColor: colors.card, borderColor: colors.separator, padding: Spacing.md, gap: Spacing.sm, marginBottom: Spacing.md }]}>
                {summaries.map(row => (
                  <RNView key={row.label} style={styles.exerciseHeader}>
                    <Text style={[Typography.footnote, { fontWeight: '600' }]}>{row.label}</Text>
                    <Text style={[Typography.footnote, { color: colors.textSecondary }]}>
                      {row.count} {row.count === 1 ? 'workout' : 'workouts'} · {row.sets} sets · {Math.round(convertWeight(row.volume, unit)).toLocaleString()} {unit}
                    </Text>
                  </RNView>
                ))}
              </RNView>
            )}
            {range ? (
              <RNView style={styles.rangeRow}>
                <Pressable
                  onPress={() => setShowRangeSheet(true)}
                  style={({ pressed }) => [styles.rangePill, { backgroundColor: colors.tint + '14' }, pressed && { opacity: 0.6 }]}
                  accessibilityRole="button"
                  accessibilityLabel={`Showing ${rangeLabel(range, new Date())}`}
                  accessibilityHint="Change the dates"
                >
                  <Ionicons name="calendar-outline" size={14} color={colors.tint} />
                  <Text style={[styles.rangePillText, { color: colors.tint }]}>{rangeLabel(range, new Date())}</Text>
                </Pressable>
                <Pressable
                  onPress={() => {
                    haptics.selection();
                    setRange(null);
                  }}
                  style={({ pressed }) => [styles.rangeClear, pressed && { opacity: 0.5 }]}
                  accessibilityRole="button"
                  accessibilityLabel="Show all dates"
                >
                  <Ionicons name="close-circle" size={20} color={colors.textTertiary} />
                </Pressable>
              </RNView>
            ) : null}
            {filterOptions.length > 0 && history.length > 0 && (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.filters}
                style={styles.filterScroll}
                accessibilityRole="radiogroup"
                accessibilityLabel="Filter by workout"
              >
                <Chip
                  label="All"
                  selected={activeFilter === null}
                  accessibilityHint="Shows every workout"
                  onPress={() => {
                    haptics.selection();
                    setFilter(null);
                  }}
                />
                {filterOptions.map(option => (
                  <Chip
                    key={option.key}
                    label={option.label}
                    selected={activeFilter === option.key}
                    accessibilityHint={`Shows only ${option.label} workouts`}
                    onPress={() => {
                      haptics.selection();
                      // Tapping the chosen workout again goes back to All
                      setFilter(activeFilter === option.key ? null : option.key);
                    }}
                  />
                ))}
              </ScrollView>
            )}
          </>
        }
        renderItem={({ item: row }) =>
          row.type === 'header' ? (
            <RNView style={styles.weekHeader}>
              <Text style={[styles.weekTitle, { color: colors.text }]} accessibilityRole="header">{row.title}</Text>
              <Text style={[styles.weekMeta, { color: colors.textSecondary }]}>
                {row.count} {row.count === 1 ? 'workout' : 'workouts'}
              </Text>
            </RNView>
          ) : (
            <SwipeableRow
              itemId={row.item.id}
              onDelete={() => handleDelete(row.item)}
              deleteLabel={`Delete ${row.item.templateName}, ${formatSessionDate(row.item.completedAt)}`}
            >
              <SessionCard
                onDelete={() => handleDelete(row.item)}
                item={row.item}
                unit={unit}
                expanded={isExpanded(row.item.id)}
                onToggle={() => toggle(row.item.id)}
                refreshKey={refreshKey}
              />
            </SwipeableRow>
          )
        }
        ListEmptyComponent={
          <RNView style={styles.empty}>
            <Ionicons name="time-outline" size={40} color={colors.textTertiary} />
            <Text style={[styles.emptyTitle, { color: colors.text }]}>
              {range && history.length > 0
                ? `No ${activeLabel ? `${activeLabel} ` : ''}workouts in ${rangePhrase(range, new Date())}`
                : advanced ? 'No matching workouts' : activeLabel ? `No ${activeLabel} workouts yet` : 'No workouts yet'}
            </Text>
            <Text style={[styles.emptyText, { color: colors.textSecondary }]}>
              {range && history.length > 0
                ? 'Try a wider range, or tap the calendar to change it.'
                : advanced ? 'Try another exercise or clear filters.' : activeLabel ? 'Finish this workout and it shows up here.' : 'Finished workouts show up here, a week at a time, newest week first.'}
            </Text>
            {/* Only when there's truly nothing yet: a narrowed view has its own way out */}
            {!activeLabel && !(range && history.length > 0) && (
              <Button
                title="Start a Workout"
                variant="secondary"
                onPress={() => router.navigate('/(tabs)/workout')}
                style={styles.emptyAction}
              />
            )}
          </RNView>
        }
      />
      <DateRangeSheet
        sessions={matching} unit={unit}
        dates={dates}
        visible={showRangeSheet}
        range={range}
        earliest={earliest}
        onClose={() => setShowRangeSheet(false)}
        onApply={r => {
          setRange(r);
          setShowRangeSheet(false);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: Spacing.xl },
  listContent: { paddingHorizontal: Spacing.lg, paddingBottom: Spacing.xxxl },
  skeleton: { paddingHorizontal: Spacing.lg },
  title: { ...TextStyles.screenTitle, marginBottom: Spacing.sm },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  rangeButton: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center', marginBottom: Spacing.sm },
  // Pill and clear button both 44 pt, 8 pt apart (a lighter wash keeps tint text over 4.5:1 in dark mode)
  rangeRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, marginBottom: Spacing.sm },
  rangePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    paddingHorizontal: Spacing.md,
    minHeight: 44,
    borderRadius: Radius.full,
  },
  rangePillText: { ...Typography.subhead, fontWeight: '600' },
  rangeClear: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  weekHeader: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.xs,
    paddingTop: Spacing.lg,
    paddingBottom: Spacing.sm,
  },
  weekTitle: { ...TextStyles.sectionTitle },
  weekMeta: { ...Typography.footnote },
  card: { borderRadius: Radius.large, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, padding: Spacing.lg, minHeight: 56 },
  cardTitleBlock: { flex: 1 },
  cardTitleRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  cardTitle: { ...Typography.headline, flexShrink: 1 },
  cardMeta: { ...Typography.footnote, marginTop: Spacing.xs, fontVariant: ['tabular-nums'] },
  details: { borderTopWidth: StyleSheet.hairlineWidth, paddingHorizontal: Spacing.lg, paddingVertical: Spacing.xs },
  detailsLoading: { marginVertical: Spacing.md },
  exercise: { paddingVertical: Spacing.md },
  divider: { borderTopWidth: StyleSheet.hairlineWidth },
  editRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', paddingTop: Spacing.xs },
  exerciseHeader: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', gap: Spacing.sm },
  exerciseName: { ...TextStyles.exerciseName, flex: 1 },
  exerciseMeta: { ...Typography.footnote, flexShrink: 0 },
  setList: { marginTop: Spacing.sm, gap: Spacing.xs },
  setRow: { flexDirection: 'row', alignItems: 'baseline', gap: Spacing.md },
  sets: { ...TextStyles.numericSmall, lineHeight: 22, flex: 1 },
  filterScroll: { marginHorizontal: -Spacing.lg, marginBottom: Spacing.xs },
  filters: { paddingHorizontal: Spacing.lg, gap: Spacing.sm },
  editButton: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: Spacing.xs,
    minHeight: 44,
    paddingHorizontal: Spacing.sm,
    marginLeft: -Spacing.sm,
    borderRadius: Radius.medium,
  },
  editText: { ...Typography.body, fontWeight: '600' },
  empty: { alignItems: 'center', paddingVertical: Spacing.section, gap: Spacing.sm },
  emptyTitle: { ...Typography.headline },
  emptyText: { ...Typography.subhead, textAlign: 'center' },
  emptyAction: { marginTop: Spacing.md },
});
