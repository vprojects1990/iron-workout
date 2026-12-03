import { useState, useCallback, useRef, useMemo } from 'react';
import { StyleSheet, ScrollView, Pressable, ActivityIndicator, Alert, View as RNView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text, View, useColors } from '@/components/Themed';
import { useWorkoutSplits, useWorkoutMutations, TemplateWithDetails } from '@/hooks/useWorkoutTemplates';
import { useWorkoutDashboard } from '@/hooks/useWorkoutDashboard';
import { useActiveWorkoutContext } from '@/contexts/ActiveWorkoutContext';
import { useRouter, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Button, SwipeableRow } from '@/components/ui';
import { TodayCard, TodayState, WeekStrip, deriveTodayState, NextUpSection } from '@/components/dashboard';
import { useNextSessionProgress } from '@/hooks/useNextSessionProgress';
import { useSettings } from '@/hooks/useSettings';
import { stripDayPrefix } from '@/utils/nextWorkout';
import { pickNextUpRows } from '@/utils/nextUpProgress';
import { Typography, TextStyles } from '@/constants/Typography';
import { Spacing, Radius, Layout } from '@/constants/Spacing';
import { haptics } from '@/utils/haptics';
import { formatLastPerformed } from '@/utils/dates';
import { logError } from '@/utils/errorLog';

const DAY_ABBREVIATIONS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function TemplateRow({ template, isLast }: { template: TemplateWithDetails; isLast: boolean }) {
  const router = useRouter();
  const colors = useColors();
  const day = template.dayOfWeek !== null ? DAY_ABBREVIATIONS[template.dayOfWeek] : null;
  const meta = [day, `${template.exerciseCount} exercises`, formatLastPerformed(template.lastPerformed)]
    .filter(Boolean)
    .join(' · ');

  return (
    <RNView style={[styles.templateRow, { backgroundColor: colors.card }]}>
      <Pressable
        style={({ pressed }) => [styles.templateMain, pressed && { backgroundColor: colors.fillPrimary }]}
        onPress={() => {
          haptics.tap();
          router.push(`/workout/${template.id}`);
        }}
        accessibilityRole="button"
        accessibilityLabel={`Start ${template.name}`}
        accessibilityHint={meta}
      >
        <Text style={[styles.templateName, { color: colors.text }]} numberOfLines={1}>
          {template.name}
        </Text>
        <Text style={[styles.templateMeta, { color: colors.textSecondary }]} numberOfLines={1}>
          {meta}
        </Text>
      </Pressable>
      {!isLast && <RNView style={[styles.rowSeparator, { backgroundColor: colors.separator }]} />}
    </RNView>
  );
}

export function TemplateGroup({
  title,
  description,
  templates,
  onDeleteTemplate,
  onEdit,
  editLabel,
  countNoun = 'days',
}: {
  title: string;
  description?: string | null;
  templates: TemplateWithDetails[];
  onDeleteTemplate: (id: string) => void;
  /** Opens Edit Split, where a day or the whole split is changed (and the split deleted). */
  onEdit: () => void;
  editLabel: string;
  /** "days" for a split, "workouts" for the standalone group. */
  countNoun?: 'days' | 'workouts';
}) {
  const [expanded, setExpanded] = useState(true);
  const colors = useColors();
  const subtitle =
    description ||
    `${templates.length} ${templates.length === 1 ? (countNoun === 'days' ? 'day' : 'workout') : countNoun}`;

  return (
    <View style={styles.group}>
      <RNView style={styles.groupHeader}>
        <Pressable
          style={styles.groupTitle}
          onPress={() => {
            haptics.selection();
            setExpanded(e => !e);
          }}
          accessibilityRole="button"
          accessibilityState={{ expanded }}
          accessibilityLabel={`${title}, ${subtitle}`}
        >
          <Text style={[styles.groupName, { color: colors.text }]}>{title}</Text>
          <Text style={[styles.groupDescription, { color: colors.textSecondary }]} numberOfLines={1}>
            {subtitle}
          </Text>
        </Pressable>
        <Pressable
          onPress={() => {
            haptics.tap();
            onEdit();
          }}
          style={({ pressed }) => [styles.editButton, pressed && { backgroundColor: colors.fillPrimary }]}
          accessibilityRole="button"
          accessibilityLabel={`${editLabel}, ${title}`}
        >
          <Text maxFontSizeMultiplier={Layout.maxLabelFontScale} style={[styles.editText, { color: colors.tint }]}>
            {editLabel}
          </Text>
        </Pressable>
        <Pressable
          onPress={() => {
            haptics.selection();
            setExpanded(e => !e);
          }}
          style={styles.iconButton}
          accessibilityRole="button"
          accessibilityLabel={expanded ? `Collapse ${title}` : `Expand ${title}`}
        >
          <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={20} color={colors.textTertiary} />
        </Pressable>
      </RNView>

      {expanded && (
        <RNView style={[styles.groupBody, { backgroundColor: colors.card, borderColor: colors.separator }]}>
          {templates.map((template, i) => (
            <SwipeableRow
              key={template.id}
              itemId={template.id}
              onDelete={() => onDeleteTemplate(template.id)}
              deleteLabel={`Delete ${template.name}`}
              style={styles.flatSwipe}
              variant="flat"
            >
              <TemplateRow template={template} isLast={i === templates.length - 1} />
            </SwipeableRow>
          ))}
        </RNView>
      )}
    </View>
  );
}

export default function WorkoutScreen() {
  const router = useRouter();
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { splits, standaloneTemplates, loading, error, refetch } = useWorkoutSplits();
  const { data: dashboardData, loading: dashboardLoading, refetch: refetchDashboard } = useWorkoutDashboard();
  // Only the first load shows a full-screen spinner; refetches on focus keep the content
  const hasLoadedRef = useRef(false);
  if (!loading && !dashboardLoading) hasLoadedRef.current = true;
  const { deleteWorkoutTemplate } = useWorkoutMutations();
  const { hasActiveWorkout, activeWorkout } = useActiveWorkoutContext();
  const { settings, refetch: refetchSettings } = useSettings();
  // A workout in progress is the one to look at; otherwise today's or the next in the split
  const activeTemplateId = activeWorkout?.templateId ?? null;
  const activeTemplateName = activeWorkout?.templateName ?? '';
  const nextUp = useMemo(
    () =>
      activeTemplateId
        ? { templateId: activeTemplateId, name: stripDayPrefix(activeTemplateName), when: 'In progress' }
        : dashboardData.nextUp,
    [activeTemplateId, activeTemplateName, dashboardData.nextUp]
  );
  const {
    progress: nextUpProgress,
    exerciseCount: nextUpExerciseCount,
    loaded: nextUpLoaded,
    refetch: refetchNextUp,
  } = useNextSessionProgress(nextUp?.templateId ?? null);
  const nextUpRows = useMemo(
    // Anything but "lbs" is kg, so a bad stored value can't turn weights into NaN
    () => pickNextUpRows(nextUpProgress, settings.weightUnit === 'lbs' ? 'lbs' : 'kg'),
    [nextUpProgress, settings.weightUnit]
  );

  useFocusEffect(
    useCallback(() => {
      refetch();
      refetchDashboard();
      void refetchNextUp();
      void refetchSettings();
    }, [refetch, refetchDashboard, refetchNextUp, refetchSettings])
  );

  const reload = () => {
    refetch();
    refetchDashboard();
  };

  const handleDeleteTemplate = async (templateId: string) => {
    try {
      await deleteWorkoutTemplate(templateId);
      reload();
    } catch (e) {
      logError('delete-template', e);
      Alert.alert('Couldn’t delete workout', 'Please try again.');
    }
  };

  if (!hasLoadedRef.current) {
    return (
      <View style={[styles.centered, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="large" color={colors.textSecondary} />
      </View>
    );
  }

  if (error) {
    return (
      <View style={[styles.centered, { backgroundColor: colors.background }]}>
        <Text style={[styles.errorTitle, { color: colors.text }]}>Couldn’t load your workouts</Text>
        <Button title="Try Again" variant="secondary" onPress={reload} style={{ marginTop: Spacing.lg }} />
      </View>
    );
  }

  const allTemplates = [...splits.flatMap(s => s.templates), ...standaloneTemplates];
  const plannedPerWeek = allTemplates.filter(t => t.dayOfWeek !== null).length;

  // The single primary action at the top of the screen
  const derived = deriveTodayState({
    active: hasActiveWorkout && activeWorkout
      ? {
          templateName: activeWorkout.templateName,
          templateId: activeWorkout.templateId,
          startedAt: activeWorkout.startedAt,
          loggedSets: activeWorkout.exercises.flatMap(e => e.sets).filter(st => st.completed).length,
          totalSets: activeWorkout.exercises.flatMap(e => e.sets).length,
        }
      : null,
    templates: allTemplates,
    workedOutToday: dashboardData.workedOutToday,
    suggestion: dashboardData.suggestedWorkout,
    nextWorkout: dashboardData.nextWorkout,
  });

  let today: TodayState | null = null;
  switch (derived.kind) {
    case 'resume':
      today = {
        kind: 'resume',
        name: derived.name,
        detail: derived.detail,
        onPress: () => {
          haptics.press();
          router.push(`/workout/${derived.templateId || 'empty'}`);
        },
      };
      break;
    case 'start':
      today = {
        kind: 'start',
        name: derived.template.name,
        detail: derived.detail,
        onPress: () => {
          haptics.press();
          router.push(`/workout/${derived.template.id}`);
        },
      };
      break;
    case 'setup':
      today = { kind: 'setup', onPress: () => router.push('/workout/create-split') };
      break;
    case 'done':
      today = { kind: 'done', next: derived.next };
      break;
  }

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={[styles.content, { paddingTop: insets.top + Spacing.sm }]}
    >
      <RNView style={styles.header}>
        <Text style={[styles.title, { color: colors.text }]}>Workout</Text>
        <Pressable
          onPress={() => {
            haptics.tap();
            router.push('/settings');
          }}
          style={styles.iconButton}
          accessibilityRole="button"
          accessibilityLabel="Settings"
        >
          <Ionicons name="settings-outline" size={24} color={colors.textSecondary} />
        </Pressable>
      </RNView>

      {today && <TodayCard state={today} />}

      {allTemplates.length > 0 && (
        <WeekStrip
          workoutCount={dashboardData.thisWeek.workoutCount}
          plannedPerWeek={plannedPerWeek}
          workoutDays={dashboardData.thisWeek.workoutDays}
        />
      )}

      {splits.map(split => (
        <TemplateGroup
          key={split.id}
          title={split.name}
          description={split.description}
          templates={split.templates}
          onDeleteTemplate={handleDeleteTemplate}
          editLabel="Edit Split"
          onEdit={() => router.push(`/workout/edit-split?splitId=${split.id}`)}
        />
      ))}

      {standaloneTemplates.length > 0 && (
        <TemplateGroup
          title="Other Workouts"
          templates={standaloneTemplates}
          onDeleteTemplate={handleDeleteTemplate}
          editLabel="Edit"
          countNoun="workouts"
          onEdit={() => router.push('/workout/edit-split?standalone=1')}
        />
      )}

      {nextUp && nextUpLoaded && nextUpExerciseCount > 0 && (
        <NextUpSection
          name={nextUp.name}
          when={nextUp.when}
          rows={nextUpRows}
          onSeeInsights={() => router.push('/insights')}
        />
      )}

      <RNView style={[styles.actionsBar, { backgroundColor: colors.card, borderColor: colors.separator }]}>
        {[
          { label: 'Empty Workout', a11y: 'Start an empty workout', icon: 'add-circle-outline' as const, route: '/workout/empty' as const },
          { label: 'New Split', a11y: 'Create a new split', icon: 'albums-outline' as const, route: '/workout/create-split' as const },
        ].map((item, i) => (
          <Pressable
            key={item.label}
            onPress={() => {
              haptics.tap();
              router.push(item.route);
            }}
            style={({ pressed }) => [
              styles.actionHalf,
              i === 1 && { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: colors.separator },
              pressed && { backgroundColor: colors.fillPrimary },
            ]}
            accessibilityRole="button"
            accessibilityLabel={item.a11y}
          >
            <Ionicons name={item.icon} size={20} color={colors.tint} />
            <Text
              maxFontSizeMultiplier={Layout.maxLabelFontScale}
              style={[styles.actionLabel, { color: colors.text }]}
              numberOfLines={1}
            >
              {item.label}
            </Text>
          </Pressable>
        ))}
      </RNView>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: {
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.xxxl,
    gap: Spacing.xl,
  },
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.xl,
  },
  errorTitle: { ...Typography.headline, textAlign: 'center' },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: -Spacing.sm,
  },
  title: { ...TextStyles.screenTitle },
  iconButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Text style matches History's "Edit Sets". Stretches to the row's full height so a tap
  // near the top or bottom on the right edits rather than starting the workout
  editButton: {
    alignSelf: 'stretch',
    minHeight: 44,
    minWidth: 44,
    paddingHorizontal: Spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.medium,
  },
  editText: { ...Typography.body, fontWeight: '600' },
  group: { gap: Spacing.xs },
  groupHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  groupTitle: {
    flex: 1,
    minHeight: 44,
    justifyContent: 'center',
    paddingLeft: Spacing.xs,
  },
  groupName: { ...Typography.headline },
  groupDescription: { ...Typography.footnote, marginTop: 2 },
  groupBody: {
    borderRadius: Radius.large,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  flatSwipe: {
    marginBottom: 0,
    borderRadius: 0,
  },
  templateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingRight: Spacing.xs,
  },
  templateMain: {
    flex: 1,
    paddingLeft: Spacing.lg,
    paddingVertical: Spacing.md,
  },
  templateName: { ...Typography.body, fontWeight: '600' },
  templateMeta: { ...Typography.footnote, marginTop: 2 },
  rowSeparator: {
    position: 'absolute',
    left: Spacing.lg,
    right: 0,
    bottom: 0,
    height: StyleSheet.hairlineWidth,
  },
  actionsBar: {
    flexDirection: 'row',
    borderRadius: Radius.large,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  actionHalf: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    minHeight: 52,
    paddingHorizontal: Spacing.md,
  },
  actionLabel: { ...Typography.body, fontWeight: '600' },
});
