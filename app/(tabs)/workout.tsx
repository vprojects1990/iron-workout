import {useSyncExternalStore} from 'react';
import {getPreferences, subscribePreferences} from '@/utils/personalisation';
import { MUSCLE_LABELS } from '@/constants/Labels';
import { copyPlan } from '@/db/copyPlan';
import { useLaunchReady } from '@/components/animations/LaunchTransition';
import { useState, useCallback, useRef, useMemo } from 'react';
import { StyleSheet, ScrollView, Pressable, Alert, View as RNView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text, View, useColors } from '@/components/Themed';
import { useWorkoutSplits, useWorkoutMutations, TemplateWithDetails } from '@/hooks/useWorkoutTemplates';
import { useWorkoutDashboard } from '@/hooks/useWorkoutDashboard';
import { useActiveWorkoutContext } from '@/contexts/ActiveWorkoutContext';
import { useRouter, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { IconSwap } from '@/components/ui/IconSwap';
import { Button, SwipeableRow, Skeleton, Bone, CardBones } from '@/components/ui';
import { TodayCard, TodayState, WeekStrip, deriveTodayState, liftsMatchHero, EmptyWorkoutRow } from '@/components/dashboard';
import { useNextSessionProgress } from '@/hooks/useNextSessionProgress';
import { useSettings } from '@/hooks/useSettings';
import { stripDayPrefix } from '@/utils/nextWorkout';
import { pickNextUpRows } from '@/utils/nextUpProgress';
import { Typography, TextStyles } from '@/constants/Typography';
import { Spacing, Radius, Layout } from '@/constants/Spacing';
import { haptics } from '@/utils/haptics';
import { formatLastPerformed, getGreeting } from '@/utils/dates';
import { logError } from '@/utils/errorLog';
import { estimateMinutes, type WorkoutEstimate } from '@/utils/workoutEstimate';
import { fetchLastWorkingSetCount, fetchRecentDurations } from '@/db/queries';

const DAY_ABBREVIATIONS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function TemplateRow({ template, isLast, onOptions }: {
  template: TemplateWithDetails; isLast: boolean; onOptions?: () => void;
}) {
  const router = useRouter();
  const colors = useColors();
  const day = template.dayOfWeek !== null ? DAY_ABBREVIATIONS[template.dayOfWeek] : null;
  const meta = [day, template.minutes ? '~' + template.minutes + ' min' : null, `${template.exerciseCount} exercises`, formatLastPerformed(template.lastPerformed)]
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
        accessibilityHint={[meta, ...(template.muscles ?? [])].join(', ')}
      >
        <Text style={[styles.templateName, { color: colors.text }]} numberOfLines={1}>
          {stripDayPrefix(template.name)}
        </Text>
        <Text style={[styles.templateMeta, { color: colors.textSecondary }]}>
          {meta}
        </Text>
        {!!template.muscles?.length && (
          <Text style={[styles.templateMeta, { color: colors.textSecondary }]}>
            {template.muscles.map(key => MUSCLE_LABELS[key] ?? key).join(' · ')}
          </Text>
        )}
      </Pressable>
      {onOptions && (
        <Pressable accessibilityRole="button" accessibilityLabel={'Options for ' + template.name}
          onPress={onOptions} style={styles.iconButton}>
          <Ionicons name="ellipsis-horizontal" size={21} color={colors.tint} />
        </Pressable>
      )}
      {!isLast && <RNView style={[styles.rowSeparator, { backgroundColor: colors.separator }]} />}
    </RNView>
  );
}

export function TemplateGroup({
  title,
  description,
  templates,
  onDeleteTemplate,
  onCopySplit,
  onOptions,
  onEdit,
  editLabel,
  countNoun = 'days',
}: {
  title: string;
  description?: string | null;
  templates: TemplateWithDetails[];
  onCopySplit?: () => void;
  onOptions?: (template: TemplateWithDetails) => void;
  onDeleteTemplate: (template: { id: string; name: string }) => void;
  /** Opens Edit Split, where a day or the whole split is changed (and the split deleted). */
  onEdit: () => void;
  editLabel: string;
  /** "days" for a split, "workouts" for the standalone group. */
  countNoun?: 'days' | 'workouts';
}) {
  const [expanded, setExpanded] = useState(true);
  const colors = useColors();
  const router = useRouter();
  const minutes = templates.reduce((sum, t) => sum + (t.minutes ?? 0), 0);
  const count = templates.reduce((sum, t) => sum + t.exerciseCount, 0);
  const trainingDays = new Set(templates.flatMap(t => t.dayOfWeek === null ? [] : [t.dayOfWeek])).size;
  const subtitle =
    description ||
    `${templates.length} ${templates.length === 1 ? (countNoun === 'days' ? 'day' : 'workout') : countNoun}`;

  return (
    <View style={styles.group}>
      <RNView style={styles.groupHeader}>
        <Pressable
          style={({ pressed }) => [styles.groupTitle, pressed && { opacity: 0.7 }]}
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
          style={({ pressed }) => [styles.iconButton, pressed && { opacity: 0.5 }]}
          accessibilityRole="button"
          accessibilityLabel={expanded ? `Collapse ${title}` : `Expand ${title}`}
        >
          <IconSwap name={expanded ? 'chevron-up' : 'chevron-down'} size={20} color={colors.textTertiary} />
        </Pressable>
      </RNView>

      {expanded && (
        <RNView style={[styles.groupBody, { backgroundColor: colors.card, borderColor: colors.separator }]}>
          {countNoun === 'days' && (
            <RNView style={{ paddingHorizontal: Spacing.md, paddingTop: Spacing.md, gap: Spacing.sm }}>
              <Text style={[Typography.footnote, { color: colors.textSecondary }]}>
                {trainingDays ? trainingDays + (trainingDays === 1 ? ' day/week' : ' days/week') : 'Flexible'} · {count} {count === 1 ? 'exercise' : 'exercises'}{minutes ? ' · ~' + minutes + ' min total' : ''}
              </Text>
              {trainingDays > 0 && (
                <RNView style={{ flexDirection: 'row', gap: 3 }}>
                  {DAY_ABBREVIATIONS.map((label, i) => {
                    const plan = templates.find(t => t.dayOfWeek === i);
                    return (
                      <Pressable key={label} disabled={!plan} accessibilityRole="button"
                        accessibilityLabel={label + ', ' + (plan ? 'edit ' + stripDayPrefix(plan.name) : 'rest')}
                        onPress={() => plan && router.push({ pathname: '/workout/edit-template', params: { templateId: plan.id } })}
                        style={{ flex: 1, minHeight: 56, borderRadius: Radius.medium, alignItems: 'center',
                          justifyContent: 'center', backgroundColor: plan ? colors.success + '1F' : colors.fillPrimary }}>
                        <Text maxFontSizeMultiplier={1.2} style={[Typography.footnote, { color: plan ? colors.successText : colors.textSecondary }]}>{label}</Text>
                        {plan ? <Ionicons name="barbell-outline" color={colors.successText} size={18} /> :
                          <Text maxFontSizeMultiplier={1.1} style={[Typography.footnote, { color: colors.textSecondary }]}>Rest</Text>}
                      </Pressable>
                    );
                  })}
                </RNView>
              )}
            </RNView>
          )}
          {templates.map((template, i) => (
            <SwipeableRow
              key={template.id}
              itemId={template.id}
              onDelete={() => onDeleteTemplate(template)}
              deleteLabel={`Delete ${template.name}`}
              style={styles.flatSwipe}
              variant="flat"
            >
              <TemplateRow onOptions={onOptions ? () => onOptions(template) : undefined} template={template} isLast={i === templates.length - 1} />
            </SwipeableRow>
          ))}
          {onCopySplit && (
            <Pressable accessibilityRole="button" accessibilityLabel={'Duplicate split ' + title}
              onPress={onCopySplit} style={{ minHeight: 44, justifyContent: 'center', alignItems: 'center' }}>
              <Text style={[Typography.subhead, { color: colors.tint }]}>Duplicate Split</Text>
            </Pressable>
          )}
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
  // Sets and time each workout took recently, read once per dashboard load (after a workout is
  // finished the dashboard reloads, so this does too)
  const estimateFor = useMemo(() => {
    const cache = new Map<string, WorkoutEstimate | null>();
    return (templateId: string): WorkoutEstimate | null => {
      if (!cache.has(templateId)) {
        try {
          cache.set(templateId, {
            sets: fetchLastWorkingSetCount(templateId),
            minutes: estimateMinutes(fetchRecentDurations(templateId, 3)),
          });
        } catch (e) {
          logError('workout-estimate', e);
          cache.set(templateId, null);
        }
      }
      return cache.get(templateId) ?? null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dashboardData]);
  const { deleteWorkoutTemplate } = useWorkoutMutations();
  const { hasActiveWorkout, activeWorkout, isLoading: restoring } = useActiveWorkoutContext();
  const { settings, loading: settingsLoading, refetch: refetchSettings } = useSettings();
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
    loaded: nextUpLoaded,
    refetch: refetchNextUp,
  } = useNextSessionProgress(nextUp?.templateId ?? null);
  // Reveal the session and its recommendations together.
  useLaunchReady(!loading && !dashboardLoading && (
    !!error || (!restoring && !settingsLoading && (!nextUp || nextUpLoaded))
  ));
  const equipmentPrefs = useSyncExternalStore(subscribePreferences, getPreferences).equipment;
  const nextUpRows = useMemo(
    // Anything but "lbs" is kg, so a bad stored value can't turn weights into NaN
    () => pickNextUpRows(nextUpProgress, settings.weightUnit === 'lbs' ? 'lbs' : 'kg', 3),
    [nextUpProgress, settings.weightUnit, equipmentPrefs]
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

  const duplicate = (kind: 'split' | 'workout', id: string, name: string) => {
    const split = kind === 'split';
    Alert.prompt(split ? 'Duplicate Split' : 'Duplicate Workout',
      split ? 'Copy the weekly schedule and targets. History stays with the original.' :
        'Create an independent copy in Other Workouts, without scheduling a second training day.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Create Copy', onPress: (title?: string) => {
          if (!title?.trim()) return Alert.alert('Enter a name for your copy');
          try {
            const copy = copyPlan(kind, id, title);
            reload();
            router.push(split ? { pathname: '/workout/edit-split', params: { splitId: copy } } : { pathname: '/workout/edit-template', params: { templateId: copy } });
          } catch (error) {
            logError('duplicate-plan', error);
            Alert.alert('Could not duplicate this plan', 'Please try again.');
          }
        } },
      ], 'plain-text', (split ? name : stripDayPrefix(name)) + ' Copy');
  };

  const options = (template: TemplateWithDetails) => Alert.alert(template.name, 'Workout plan', [
    { text: 'Edit Workout', onPress: () => router.push({ pathname: '/workout/edit-template', params: { templateId: template.id } }) },
    { text: 'Duplicate Workout', onPress: () => duplicate('workout', template.id, template.name) },
    { text: 'Delete Workout', style: 'destructive', onPress: () => handleDeleteTemplate(template) },
    { text: 'Cancel', style: 'cancel' },
  ]);

  const handleDeleteTemplate = (template: { id: string; name: string }) => {
    if (restoring || template.id === activeTemplateId) {
      Alert.alert('Workout in progress', 'Finish or discard the active workout before deleting its plan.');
      return;
    }
    Alert.alert(`Delete ${template.name}?`, 'The workout and its exercises are removed from your splits. Workouts you’ve already logged stay in History.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          void (async () => {
            try {
              await deleteWorkoutTemplate(template.id);
              reload();
            } catch (e) {
              logError('delete-template', e);
              Alert.alert('Couldn’t delete workout', 'Please try again.');
            }
          })();
        },
      },
    ]);
  };

  if (!hasLoadedRef.current) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        {/* Shaped like the screen: greeting, week, hero, empty-workout row, splits */}
        <Skeleton style={[styles.content, { paddingTop: insets.top + Spacing.sm }]}>
          <Bone width="62%" height={34} radius={Radius.small} />
          <Bone height={22} />
          <CardBones header rows={3} />
          <Bone height={56} radius={Radius.large} />
          <CardBones rows={3} />
        </Skeleton>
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

  const withDuration = (template: TemplateWithDetails) => template.lastPerformed
    ? { ...template, minutes: estimateFor(template.id)?.minutes ?? template.minutes }
    : template;
  const allTemplates = [...splits.flatMap(s => s.templates), ...standaloneTemplates];
  const plannedDays = allTemplates.flatMap(t => t.dayOfWeek === null ? [] : [t.dayOfWeek]);

  // The single primary action at the top of the screen
  const derived = deriveTodayState({
    estimateFor,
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
        completion: derived.completion,
        name: stripDayPrefix(derived.name),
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
        name: stripDayPrefix(derived.template.name),
        context: derived.context,
        restUntil: derived.restUntil,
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

  const heroLifts =
    nextUpLoaded && nextUpRows.length > 0 && liftsMatchHero(derived, nextUp?.templateId ?? null)
      ? { rows: nextUpRows, onSeeInsights: () => router.navigate({pathname:'/insights',params:{shortcut:String(Date.now())}}) }
      : null;

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background, marginTop: insets.top }]}
      contentContainerStyle={[styles.content, { paddingTop: Spacing.sm }]}
    >
      <RNView style={styles.header}>
        {/* Recomputed on every render, and the tab re-renders each time it comes into focus */}
        <Text
          style={[styles.title, { color: colors.text }]}
          accessibilityRole="header"
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.8}
        >
          {getGreeting(new Date())}
        </Text>
        <Pressable
          onPress={() => {
            haptics.tap();
            router.push('/settings');
          }}
          style={({ pressed }) => [styles.iconButton, pressed && { opacity: 0.5 }]}
          accessibilityRole="button"
          accessibilityLabel="Settings"
        >
          <Ionicons name="settings-outline" size={24} color={colors.textSecondary} />
        </Pressable>
      </RNView>

      {allTemplates.length > 0 && (
        <WeekStrip
          workoutCount={dashboardData.thisWeek.workoutCount}
          plannedDays={plannedDays}
          workoutDays={dashboardData.thisWeek.workoutDays}
        />
      )}

      {today && <TodayCard state={today} lifts={heroLifts} />}

      {today?.kind !== 'resume' && <EmptyWorkoutRow />}

      {allTemplates.length > 0 && (
        <RNView style={styles.libraryHeader}>
          <Text style={[styles.libraryTitle, { color: colors.text }]} accessibilityRole="header">
            {splits.length > 0 ? 'Your Splits' : 'Your Workouts'}
          </Text>
          <Pressable
            onPress={() => {
              haptics.tap();
              router.push('/workout/create-split');
            }}
            style={({ pressed }) => [styles.newSplit, pressed && { backgroundColor: colors.fillPrimary }]}
            accessibilityRole="button"
            accessibilityLabel="New Split"
            accessibilityHint="Plans a new weekly rotation"
          >
            <Ionicons name="add" size={20} color={colors.tint} />
            <Text maxFontSizeMultiplier={Layout.maxLabelFontScale} style={[styles.editText, { color: colors.tint }]}>
              New Split
            </Text>
          </Pressable>
        </RNView>
      )}

      {splits.map(split => (
        <TemplateGroup
          key={split.id}
          title={split.name}
          description={split.description}
          templates={split.templates.map(withDuration)}
          onCopySplit={() => duplicate('split', split.id, split.name)}
          onOptions={options}
          onDeleteTemplate={handleDeleteTemplate}
          editLabel="Edit Split"
          onEdit={() => router.push(`/workout/edit-split?splitId=${split.id}`)}
        />
      ))}

      {standaloneTemplates.length > 0 && (
        <TemplateGroup
          title="Other Workouts"
          templates={standaloneTemplates.map(withDuration)}
          onOptions={options}
          onDeleteTemplate={handleDeleteTemplate}
          editLabel="Edit"
          countNoun="workouts"
          onEdit={() => router.push('/workout/edit-split?standalone=1')}
        />
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: {
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.xxxl,
    gap: Spacing.md,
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
  title: { ...TextStyles.screenTitle, flex: 1, marginRight: Spacing.sm },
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
  // The library starts here: "Your Splits" with New Split beside it, like Edit Split on each group
  libraryHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: Spacing.xs,
    marginBottom: -Spacing.sm,
  },
  libraryTitle: { ...Typography.title3, paddingLeft: Spacing.xs },
  newSplit: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xxs,
    minHeight: 44,
    paddingLeft: Spacing.sm,
    paddingRight: Spacing.xs,
    borderRadius: Radius.medium,
  },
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
  groupDescription: { ...Typography.footnote, marginTop: Spacing.xs },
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
  templateMeta: { ...Typography.footnote, marginTop: Spacing.xs },
  rowSeparator: {
    position: 'absolute',
    left: Spacing.lg,
    right: 0,
    bottom: 0,
    height: StyleSheet.hairlineWidth,
  },
});
