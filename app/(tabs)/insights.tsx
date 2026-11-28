import { useState, useCallback, useMemo, useRef } from 'react';
import { StyleSheet, ScrollView, ActivityIndicator, Pressable, Modal, FlatList, View as RNView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text, View, useColors } from '@/components/Themed';
import { useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useProgressiveOverload, ExerciseProgress } from '@/hooks/useProgressiveOverload';
import { useSettings, WeightUnit } from '@/hooks/useSettings';
import { useWorkoutSplits } from '@/hooks/useWorkoutTemplates';
import { fetchRecentSessions } from '@/db/queries';
import { describeProgress, ProgressTone } from '@/components/insights/describeProgress';
import { Button, SegmentedControl } from '@/components/ui';
import { Typography, TextStyles } from '@/constants/Typography';
import { Spacing, Radius } from '@/constants/Spacing';
import { haptics } from '@/utils/haptics';
import { EQUIPMENT_LABELS } from '@/constants/Labels';
import { logError } from '@/utils/errorLog';

type FilterMode = 'all' | 'template' | 'session';

const MUSCLE_LABELS: Record<string, string> = {
  chest: 'Chest', back: 'Back', shoulders: 'Shoulders', biceps: 'Biceps', triceps: 'Triceps',
  forearms: 'Forearms', quads: 'Quads', hamstrings: 'Hamstrings', glutes: 'Glutes', calves: 'Calves', core: 'Core',
};
const MUSCLE_ORDER = Object.keys(MUSCLE_LABELS);

function formatShortDate(date: Date): string {
  return date.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}

function useToneColor() {
  const colors = useColors();
  return (tone: ProgressTone) =>
    tone === 'progress' ? colors.successText : tone === 'attention' ? colors.warningText : colors.textSecondary;
}

function ExerciseRow({ progress, unit, isLast }: { progress: ExerciseProgress; unit: WeightUnit; isLast: boolean }) {
  const colors = useColors();
  const toneColor = useToneColor();
  const d = describeProgress(progress, unit);

  return (
    <RNView
      style={styles.exerciseRow}
      accessible
      accessibilityLabel={`${progress.exerciseName}, ${d.label}. ${d.trend ?? ''}. ${d.reason}`}
    >
      <RNView style={styles.exerciseTop}>
        <RNView style={styles.exerciseNameBlock}>
          <Text style={[styles.exerciseName, { color: colors.text }]} numberOfLines={1}>{progress.exerciseName}</Text>
          <Text style={[styles.exerciseMeta, { color: colors.textTertiary }]}>
            {EQUIPMENT_LABELS[progress.equipment as keyof typeof EQUIPMENT_LABELS] ?? progress.equipment}
          </Text>
        </RNView>
        <Text style={[styles.statusLabel, { color: toneColor(d.tone) }]}>{d.label}</Text>
      </RNView>
      {d.trend && <Text style={[styles.trend, { color: colors.text }]}>{d.trend}</Text>}
      <Text style={[styles.reason, { color: colors.textSecondary }]}>{d.reason}</Text>
      {!isLast && <RNView style={[styles.separator, { backgroundColor: colors.separator }]} />}
    </RNView>
  );
}

function PickerSheet<T extends { id: string }>({
  visible, title, items, selectedId, onSelect, onClose, renderLabel, renderDetail, emptyText,
}: {
  visible: boolean;
  title: string;
  items: T[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onClose: () => void;
  renderLabel: (item: T) => string;
  renderDetail: (item: T) => string;
  emptyText: string;
}) {
  const colors = useColors();
  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={[styles.sheet, { backgroundColor: colors.groupedBackground }]}>
        <RNView style={[styles.sheetHeader, { borderBottomColor: colors.separator }]}>
          <Text style={[styles.sheetTitle, { color: colors.text }]}>{title}</Text>
          <Pressable onPress={onClose} style={styles.sheetDone} accessibilityRole="button" accessibilityLabel="Done">
            <Text style={[styles.sheetDoneText, { color: colors.tint }]}>Done</Text>
          </Pressable>
        </RNView>
        <FlatList
          data={items}
          keyExtractor={item => item.id}
          contentContainerStyle={styles.sheetList}
          renderItem={({ item }) => {
            const selected = item.id === selectedId;
            return (
              <Pressable
                onPress={() => {
                  haptics.selection();
                  onSelect(item.id);
                  onClose();
                }}
                style={({ pressed }) => [styles.sheetRow, { backgroundColor: pressed ? colors.fillPrimary : colors.card, borderBottomColor: colors.separator }]}
                accessibilityRole="button"
                accessibilityState={{ selected }}
              >
                <RNView style={styles.sheetRowText}>
                  <Text style={[styles.sheetRowLabel, { color: colors.text }]}>{renderLabel(item)}</Text>
                  <Text style={[styles.sheetRowDetail, { color: colors.textSecondary }]}>{renderDetail(item)}</Text>
                </RNView>
                {selected && <Ionicons name="checkmark" size={20} color={colors.tint} />}
              </Pressable>
            );
          }}
          ListEmptyComponent={<Text style={[styles.sheetEmpty, { color: colors.textSecondary }]}>{emptyText}</Text>}
        />
      </View>
    </Modal>
  );
}

export default function InsightsScreen() {
  const { settings, refetch: refetchSettings } = useSettings();
  const unit = settings.weightUnit as WeightUnit;
  const colors = useColors();
  const insets = useSafeAreaInsets();

  const [filterMode, setFilterMode] = useState<FilterMode>('all');
  const [selectedTemplateId, setSelectedTemplateId] = useState<string | null>(null);
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [expandedMuscles, setExpandedMuscles] = useState<Set<string>>(new Set());
  const [recentSessions, setRecentSessions] = useState<{ id: string; templateName: string; completedAt: Date }[]>([]);

  const { splits, standaloneTemplates, refetch: refetchTemplates } = useWorkoutSplits();
  const allTemplates = useMemo(() => [...splits.flatMap(s => s.templates), ...standaloneTemplates], [splits, standaloneTemplates]);

  // Only filter by selections that still exist (a template or session may have been deleted)
  const selectedTemplate = allTemplates.find(t => t.id === selectedTemplateId);
  const selectedSession = recentSessions.find(s => s.id === selectedSessionId);
  const progressOptions = useMemo(() => {
    if (filterMode === 'template' && selectedTemplate) return { templateId: selectedTemplate.id };
    if (filterMode === 'session' && selectedSession) return { sessionId: selectedSession.id };
    return undefined;
  }, [filterMode, selectedTemplate, selectedSession]);

  const { exerciseProgress, loading, error, refetch } = useProgressiveOverload(progressOptions);
  const hasLoadedRef = useRef(false);
  if (!loading) hasLoadedRef.current = true;

  useFocusEffect(
    useCallback(() => {
      refetch();
      refetchTemplates();
      void refetchSettings();
      try {
        setRecentSessions(fetchRecentSessions(10));
      } catch (e) {
        logError('insights-recent-sessions', e);
      }
    }, [refetch, refetchTemplates, refetchSettings])
  );

  const changeMode = (mode: FilterMode) => {
    setFilterMode(mode);
    if (mode === 'all') {
      setSelectedTemplateId(null);
      setSelectedSessionId(null);
    } else if ((mode === 'template' && !selectedTemplateId) || (mode === 'session' && !selectedSessionId)) {
      setPickerOpen(true);
    }
  };

  const pickerLabel = filterMode === 'template'
    ? selectedTemplate?.name ?? 'Choose a workout'
    : selectedSession
      ? `${selectedSession.templateName} · ${formatShortDate(selectedSession.completedAt)}`
      : 'Choose a session';

  const withData = exerciseProgress.filter(p => p.currentWeight !== null);
  const described = withData.map(p => ({ p, d: describeProgress(p, unit) }));
  const attention = described
    .filter(x => x.d.needsAttention)
    .sort((a, b) => Number(b.p.readyToIncrease) - Number(a.p.readyToIncrease));
  const counts = {
    progressing: withData.filter(p => p.status === 'progressing').length,
    holding: withData.filter(p => p.status === 'maintaining').length,
    stalled: withData.filter(p => p.status === 'stalled').length,
  };
  const byMuscle = new Map<string, ExerciseProgress[]>();
  for (const p of withData) {
    const list = byMuscle.get(p.primaryMuscle) ?? [];
    list.push(p);
    byMuscle.set(p.primaryMuscle, list);
  }
  const muscles = [...MUSCLE_ORDER.filter(m => byMuscle.has(m)), ...[...byMuscle.keys()].filter(m => !MUSCLE_ORDER.includes(m))];

  const toggleMuscle = (muscle: string) => {
    haptics.selection();
    setExpandedMuscles(prev => {
      const next = new Set(prev);
      if (next.has(muscle)) next.delete(muscle);
      else next.add(muscle);
      return next;
    });
  };

  const body = () => {
    if (!hasLoadedRef.current) {
      return <ActivityIndicator style={styles.loading} color={colors.textSecondary} />;
    }
    if (error) {
      return (
        <RNView style={styles.empty}>
          <Text style={[styles.emptyTitle, { color: colors.text }]}>Couldn’t load insights</Text>
          <Button title="Try Again" variant="secondary" onPress={refetch} style={{ marginTop: Spacing.lg }} />
        </RNView>
      );
    }
    if (filterMode !== 'all' && !progressOptions) {
      return (
        <RNView style={styles.empty}>
          <Text style={[styles.emptyText, { color: colors.textSecondary }]}>
            {filterMode === 'template' ? 'Choose a workout to see its exercises.' : 'Choose a session to see its exercises.'}
          </Text>
        </RNView>
      );
    }
    if (withData.length === 0) {
      return (
        <RNView style={styles.empty}>
          <Ionicons name="analytics-outline" size={40} color={colors.textTertiary} />
          <Text style={[styles.emptyTitle, { color: colors.text }]}>Not enough data yet</Text>
          <Text style={[styles.emptyText, { color: colors.textSecondary }]}>
            {filterMode === 'all' ? 'Log a few workouts and your progress shows up here.' : 'Nothing logged for this selection.'}
          </Text>
        </RNView>
      );
    }
    return (
      <>
        <Text style={[styles.summary, { color: colors.textSecondary }]} accessibilityRole="summary">
          <Text style={{ color: colors.successText }}>{counts.progressing} progressing</Text>
          {'  ·  '}{counts.holding} holding{'  ·  '}
          <Text style={{ color: counts.stalled > 0 ? colors.warningText : colors.textSecondary }}>{counts.stalled} stalled</Text>
        </Text>

        {attention.length > 0 && (
          <RNView style={styles.section}>
            <Text style={[styles.sectionTitle, { color: colors.text }]} accessibilityRole="header">Needs attention</Text>
            <RNView style={[styles.group, { backgroundColor: colors.card, borderColor: colors.separator }]}>
              {attention.map(({ p }, i) => (
                <ExerciseRow key={p.exerciseId} progress={p} unit={unit} isLast={i === attention.length - 1} />
              ))}
            </RNView>
          </RNView>
        )}

        <RNView style={styles.section}>
          <Text style={[styles.sectionTitle, { color: colors.text }]} accessibilityRole="header">By muscle</Text>
          <RNView style={[styles.group, { backgroundColor: colors.card, borderColor: colors.separator }]}>
            {muscles.map((muscle, mi) => {
              const list = byMuscle.get(muscle) ?? [];
              const expanded = expandedMuscles.has(muscle);
              const stalled = list.filter(p => p.status === 'stalled').length;
              return (
                <RNView key={muscle}>
                  <Pressable
                    onPress={() => toggleMuscle(muscle)}
                    style={({ pressed }) => [styles.muscleHeader, pressed && { backgroundColor: colors.fillPrimary }]}
                    accessibilityRole="button"
                    accessibilityState={{ expanded }}
                    accessibilityLabel={`${MUSCLE_LABELS[muscle] ?? muscle}, ${list.length} exercises${stalled ? `, ${stalled} stalled` : ''}`}
                  >
                    <Text style={[styles.muscleName, { color: colors.text }]}>{MUSCLE_LABELS[muscle] ?? muscle}</Text>
                    <Text style={[styles.muscleCount, { color: stalled ? colors.warningText : colors.textTertiary }]}>
                      {stalled ? `${stalled} stalled` : `${list.length}`}
                    </Text>
                    <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={18} color={colors.textTertiary} />
                  </Pressable>
                  {expanded && (
                    <RNView style={[styles.muscleBody, { borderTopColor: colors.separator }]}>
                      {list.map((p, i) => (
                        <ExerciseRow key={p.exerciseId} progress={p} unit={unit} isLast={i === list.length - 1} />
                      ))}
                    </RNView>
                  )}
                  {mi < muscles.length - 1 && <RNView style={[styles.separator, { backgroundColor: colors.separator }]} />}
                </RNView>
              );
            })}
          </RNView>
        </RNView>
      </>
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={[styles.content, { paddingTop: insets.top + Spacing.sm }]}>
        <Text style={[styles.title, { color: colors.text }]} accessibilityRole="header">Insights</Text>

        <SegmentedControl<FilterMode>
          options={[
            { label: 'All', value: 'all' },
            { label: 'Workout', value: 'template' },
            { label: 'Session', value: 'session' },
          ]}
          selectedValue={filterMode}
          onValueChange={changeMode}
        />

        {filterMode !== 'all' && (
          <Pressable
            onPress={() => setPickerOpen(true)}
            style={({ pressed }) => [styles.pickerRow, { backgroundColor: pressed ? colors.fillPrimary : colors.card, borderColor: colors.separator }]}
            accessibilityRole="button"
            accessibilityHint="Opens a list to choose from"
          >
            <Text style={[styles.pickerText, { color: colors.text }]} numberOfLines={1}>{pickerLabel}</Text>
            <Ionicons name="chevron-forward" size={18} color={colors.textTertiary} />
          </Pressable>
        )}

        <RNView style={{ opacity: loading && hasLoadedRef.current ? 0.5 : 1 }}>{body()}</RNView>
      </ScrollView>

      {filterMode === 'template' ? (
        <PickerSheet
          visible={pickerOpen}
          title="Choose Workout"
          items={allTemplates}
          selectedId={selectedTemplateId}
          onSelect={setSelectedTemplateId}
          onClose={() => setPickerOpen(false)}
          renderLabel={t => t.name}
          renderDetail={t => `${t.exerciseCount} exercises`}
          emptyText="No workouts yet."
        />
      ) : (
        <PickerSheet
          visible={pickerOpen && filterMode === 'session'}
          title="Choose Session"
          items={recentSessions}
          selectedId={selectedSessionId}
          onSelect={setSelectedSessionId}
          onClose={() => setPickerOpen(false)}
          renderLabel={s => s.templateName}
          renderDetail={s => formatShortDate(s.completedAt)}
          emptyText="No completed sessions yet."
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { paddingHorizontal: Spacing.lg, paddingBottom: Spacing.xxxl, gap: Spacing.lg },
  title: { ...TextStyles.screenTitle },
  loading: { marginTop: Spacing.section },
  pickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 44,
    paddingHorizontal: Spacing.lg,
    borderRadius: Radius.large,
    borderWidth: StyleSheet.hairlineWidth,
    marginTop: -Spacing.sm,
  },
  pickerText: { ...Typography.body, flex: 1 },
  summary: { ...Typography.subhead, fontWeight: '600', fontVariant: ['tabular-nums'] },
  section: { gap: Spacing.sm },
  sectionTitle: { ...Typography.headline, paddingHorizontal: Spacing.xs },
  group: { borderRadius: Radius.large, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  exerciseRow: { paddingHorizontal: Spacing.lg, paddingVertical: Spacing.md },
  exerciseTop: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.md },
  exerciseNameBlock: { flex: 1 },
  exerciseName: { ...Typography.body, fontWeight: '600' },
  exerciseMeta: { ...Typography.footnote },
  statusLabel: { ...Typography.subhead, fontWeight: '600' },
  trend: { ...TextStyles.numericSmall, marginTop: Spacing.sm },
  reason: { ...Typography.footnote, marginTop: Spacing.xs },
  separator: { position: 'absolute', left: Spacing.lg, right: 0, bottom: 0, height: StyleSheet.hairlineWidth },
  muscleHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    minHeight: 48,
    paddingHorizontal: Spacing.lg,
  },
  muscleName: { ...Typography.body, fontWeight: '600', flex: 1 },
  muscleCount: { ...Typography.subhead, fontVariant: ['tabular-nums'] },
  muscleBody: { borderTopWidth: StyleSheet.hairlineWidth },
  empty: { alignItems: 'center', paddingVertical: Spacing.section, gap: Spacing.sm },
  emptyTitle: { ...Typography.headline },
  emptyText: { ...Typography.subhead, textAlign: 'center' },
  sheet: { flex: 1 },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 56,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  sheetTitle: { ...Typography.headline },
  sheetDone: { position: 'absolute', right: Spacing.sm, minWidth: 44, minHeight: 44, justifyContent: 'center', paddingHorizontal: Spacing.sm },
  sheetDoneText: { ...Typography.body, fontWeight: '600' },
  sheetList: { paddingVertical: Spacing.lg },
  sheetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 56,
    paddingHorizontal: Spacing.lg,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  sheetRowText: { flex: 1 },
  sheetRowLabel: { ...Typography.body },
  sheetRowDetail: { ...Typography.footnote },
  sheetEmpty: { ...Typography.subhead, textAlign: 'center', marginTop: Spacing.xl },
});
