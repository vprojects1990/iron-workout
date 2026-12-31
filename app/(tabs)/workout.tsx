import Storage from 'expo-sqlite/kv-store';
import { Modal, Platform, StatusBar } from 'react-native';
import { useColorScheme } from '@/components/useColorScheme';
import { PlanPreview, SessionRecap } from '@/components/dashboard/PlanPreview';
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
import { Button, Skeleton, Bone, CardBones } from '@/components/ui';
import { TodayCard, TodayState, WeekStrip, deriveTodayState, EmptyWorkoutRow } from '@/components/dashboard';
import { useSettings } from '@/hooks/useSettings';
import { stripDayPrefix } from '@/utils/nextWorkout';
import { Typography } from '@/constants/Typography';
import { Spacing, Radius } from '@/constants/Spacing';
import { haptics } from '@/utils/haptics';
import { getGreeting } from '@/utils/dates';
import { logError } from '@/utils/errorLog';
import { estimateMinutes, type WorkoutEstimate } from '@/utils/workoutEstimate';
import { fetchLastWorkingSetCount, fetchRecentDurations } from '@/db/queries';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const selectionKey = 'iron.home.split';
type Plan = TemplateWithDetails;
export function TemplateRow({
  template: t,
  onOptions,
  onPreview,
  done,
}: {
  template: Plan;
  onOptions?: () => void;
  onPreview?: (t: Plan) => void;
  done?: boolean;
}) {
  const router = useRouter(),
    c = useColors();
  const today = t.dayOfWeek === (new Date().getDay() + 6) % 7;
  const day = t.dayOfWeek == null ? '' : DAYS[t.dayOfWeek];
  return (
    <RNView
      style={[
        styles.row,
        styles.training,
        { backgroundColor: today ? c.tint + '12' : c.card, borderColor: today ? c.tint + '65' : c.separator },
      ]}
    >
      <Pressable
        style={({ pressed }) => [
          styles.row,
          { flex: 1, minHeight: 68, paddingVertical: 9, opacity: pressed ? 0.55 : 1 },
        ]}
        accessibilityRole="button"
        accessibilityLabel={(onPreview ? 'Preview ' : 'Start ') + t.name}
        accessibilityHint={[
          day,
          today ? 'Today' : '',
          done ? 'Completed' : '',
          t.minutes ? t.minutes + ' minutes' : '',
        ]
          .filter(Boolean)
          .join(', ')}
        onPress={() => (onPreview ? onPreview(t) : router.push(('/workout/' + t.id) as `/workout/${string}`))}
      >
        {!!day && (
          <RNView
            style={[
              styles.day,
              { backgroundColor: today ? c.tint + '22' : done ? c.success + '19' : c.fillSecondary },
            ]}
          >
            <Text
              maxFontSizeMultiplier={1.2}
              style={[
                Typography.footnote,
                { fontWeight: '600', color: today ? c.tint : done ? c.successText : c.textSecondary },
              ]}
            >
              {day}
            </Text>
          </RNView>
        )}
        <RNView style={{ flex: 1, gap: 3 }}>
          <Text style={Typography.headline} numberOfLines={1}>
            {stripDayPrefix(t.name)}
          </Text>
          <Text style={[Typography.footnote, { color: c.textSecondary }]}>
            {t.exerciseCount} {t.exerciseCount === 1 ? 'exercise' : 'exercises'}
            {t.minutes ? ' · ~' + t.minutes + ' min' : ''}
          </Text>
        </RNView>
        {today && (
          <Text maxFontSizeMultiplier={1.2} style={[Typography.footnote, { color: c.tint, fontWeight: '600' }]}>
            Today
          </Text>
        )}
        {done && <Ionicons name="checkmark-circle" size={21} color={c.successText} />}
      </Pressable>
      {onOptions && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={'Options for ' + t.name}
          onPress={onOptions}
          style={styles.iconButton}
        >
          <Ionicons name="ellipsis-horizontal" size={18} color={c.textSecondary} />
        </Pressable>
      )}
    </RNView>
  );
}

export function TemplateGroup({
  title,
  templates,
  onOptions,
  onEdit,
  onCopySplit,
  onDelete,
  onSwitch,
  countNoun = 'days',
  onPreview,
  completed = [],
}: {
  title: string;
  templates: Plan[];
  onOptions?: (t: Plan) => void;
  onEdit: () => void;
  onCopySplit?: () => void;
  onDelete?: () => void;
  onSwitch?: () => void;
  countNoun?: 'days' | 'workouts';
  onPreview?: (t: Plan) => void;
  completed?: string[];
}) {
  const [expanded, toggle] = useState(false);
  const c = useColors(),
    router = useRouter();
  const scheduled = countNoun === 'days' && templates.some((t) => t.dayOfWeek != null);
  const days = new Set(templates.flatMap((t) => (t.dayOfWeek == null ? [] : [t.dayOfWeek]))).size;
  const subtitle = scheduled
    ? days + (days === 1 ? ' day' : ' days') + ' per week'
    : templates.length + (templates.length === 1 ? ' workout' : ' workouts');
  const menu = () =>
    Alert.alert(title, undefined, [
      { text: countNoun === 'days' ? 'Edit Split' : 'Edit Workouts', onPress: onEdit },
      ...(onSwitch ? [{ text: 'Switch Split', onPress: onSwitch }] : []),
      { text: 'Create Split', onPress: () => router.push('/workout/create-split') },
      ...(onCopySplit ? [{ text: 'Duplicate Split', onPress: onCopySplit }] : []),
      ...(onDelete ? [{ text: 'Delete Split', style: 'destructive' as const, onPress: onDelete }] : []),
      { text: 'Cancel', style: 'cancel' },
    ]);
  const renderPlan = (t: Plan) => (
    <TemplateRow
      key={t.id}
      template={t}
      done={completed.includes(t.id)}
      onPreview={onPreview}
      onOptions={onOptions ? () => onOptions(t) : undefined}
    />
  );
  return (
    <RNView>
      <RNView style={styles.row}>
        <Text accessibilityRole="header" style={[Typography.title3, { flex: 1 }]}>
          {countNoun === 'days' ? 'Your split' : 'Other workouts'}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={'Manage ' + title}
          style={styles.iconButton}
          onPress={menu}
        >
          <Ionicons name="ellipsis-horizontal" size={22} color={c.textSecondary} />
        </Pressable>
      </RNView>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={(expanded ? 'Collapse ' : 'Expand ') + title}
        accessibilityState={{ expanded }}
        onPress={() => {
          haptics.selection();
          toggle(!expanded);
        }}
        style={[styles.row, { minHeight: 62 }]}
      >
        <RNView style={{ flex: 1 }}>
          {countNoun === 'days' && <Text style={Typography.headline}>{title}</Text>}
          <Text style={[Typography.subhead, { color: c.textSecondary }]}>{subtitle}</Text>
        </RNView>
        <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={19} color={c.textSecondary} />
      </Pressable>
      {expanded && (
        <RNView style={{ gap: 8, marginTop: 10 }}>
          {scheduled ? (
            <>
              {DAYS.map((label, i) => {
                const plans = templates.filter((t) => t.dayOfWeek === i);
                return plans.length ? (
                  plans.map(renderPlan)
                ) : (
                  <RNView key={label} style={[styles.row, { minHeight: 28, paddingLeft: 12 }]}>
                    <Text
                      style={[Typography.footnote, { width: 44, textAlign: 'center', color: c.textSecondary }]}
                    >
                      {label}
                    </Text>
                    <Text style={[Typography.footnote, { color: c.textSecondary }]}>Rest</Text>
                  </RNView>
                );
              })}
              {templates.filter((t) => t.dayOfWeek == null).map(renderPlan)}
            </>
          ) : (
            templates.map(renderPlan)
          )}
        </RNView>
      )}
    </RNView>
  );
}
export default function WorkoutScreen() {
  const router = useRouter();
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const dark = useColorScheme() === 'dark';
  const pendingStart = useRef<string | null>(null);
  const startAfterPreview = () => {
    const id = pendingStart.current;
    pendingStart.current = null;
    if (id) router.push(`/workout/${id}`);
  };
  const { splits, standaloneTemplates, loading, error, refetch } = useWorkoutSplits();
  const [selected, select] = useState(() => {
    try {
      return Storage.getItemSync(selectionKey);
    } catch {
      return null;
    }
  });
  const split = splits.find((s) => s.id === selected) ?? splits.find((s) => s.templates.length) ?? splits[0];
  const [preview, show] = useState<Plan | null>(null);
  const {
    data: dashboardData,
    loading: dashboardLoading,
    refetch: refetchDashboard,
  } = useWorkoutDashboard(split?.id);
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
  const { deleteWorkoutTemplate, deleteWorkoutSplit } = useWorkoutMutations();
  const { hasActiveWorkout, activeWorkout, isLoading: restoring } = useActiveWorkoutContext();
  const { settings, loading: settingsLoading, refetch: refetchSettings } = useSettings();
  const activeTemplateId = activeWorkout?.templateId ?? null;
  const unit = settings.weightUnit === 'lbs' ? 'lbs' : 'kg';
  useLaunchReady(!loading && !dashboardLoading && (!!error || (!restoring && !settingsLoading)));
  useFocusEffect(
    useCallback(() => {
      refetch();
      refetchDashboard();
      void refetchSettings();
    }, [refetch, refetchDashboard, refetchSettings]),
  );

  const reload = () => {
    refetch();
    refetchDashboard();
  };

  const duplicate = (kind: 'split' | 'workout', id: string, name: string) => {
    const split = kind === 'split';
    Alert.prompt(
      split ? 'Duplicate Split' : 'Duplicate Workout',
      split
        ? 'Copy the weekly schedule and targets. History stays with the original.'
        : 'Create an independent copy in Other Workouts, without scheduling a second training day.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Create Copy',
          onPress: (title?: string) => {
            if (!title?.trim()) return Alert.alert('Enter a name for your copy');
            try {
              const copy = copyPlan(kind, id, title);
              reload();
              router.push(
                split
                  ? { pathname: '/workout/edit-split', params: { splitId: copy } }
                  : { pathname: '/workout/edit-template', params: { templateId: copy } },
              );
            } catch (error) {
              logError('duplicate-plan', error);
              Alert.alert('Could not duplicate this plan', 'Please try again.');
            }
          },
        },
      ],
      'plain-text',
      (split ? name : stripDayPrefix(name)) + ' Copy',
    );
  };

  const options = (template: TemplateWithDetails) =>
    Alert.alert(template.name, 'Workout plan', [
      {
        text: 'Edit Workout',
        onPress: () => router.push({ pathname: '/workout/edit-template', params: { templateId: template.id } }),
      },
      { text: 'Duplicate Workout', onPress: () => duplicate('workout', template.id, template.name) },
      { text: 'Delete Workout', style: 'destructive', onPress: () => handleDeleteTemplate(template) },
      { text: 'Cancel', style: 'cancel' },
    ]);

  const handleDeleteTemplate = (template: { id: string; name: string }) => {
    if (restoring || template.id === activeTemplateId) {
      Alert.alert('Workout in progress', 'Finish or discard the active workout before deleting its plan.');
      return;
    }
    Alert.alert(
      `Delete ${template.name}?`,
      'The workout and its exercises are removed from your splits. Workouts you’ve already logged stay in History.',
      [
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
      ],
    );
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

  const withDuration = (template: TemplateWithDetails) =>
    template.lastPerformed
      ? { ...template, minutes: estimateFor(template.id)?.minutes ?? template.minutes }
      : template;
  const scheduled = split?.templates.length ? split.templates : standaloneTemplates;
  const plannedDays = scheduled.flatMap((t) => (t.dayOfWeek === null ? [] : [t.dayOfWeek]));
  const switchSplit = () =>
    Alert.alert('Choose split', undefined, [
      ...splits.map((s) => ({
        text: s.name,
        onPress: () => {
          select(s.id);
          try {
            Storage.setItemSync(selectionKey, s.id);
          } catch (e) {
            logError('save-split', e);
          }
        },
      })),
      { text: 'Cancel', style: 'cancel' },
    ]);
  const removeSplit = () => {
    if (!split) return;
    if (restoring || split.templates.some((t) => t.id === activeTemplateId))
      return Alert.alert('Workout in progress', 'Finish or discard this workout before deleting the split.');
    Alert.alert('Delete ' + split.name + '?', 'This also removes its workouts. Your logged history stays.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteWorkoutSplit(split.id);
            reload();
          } catch (e) {
            logError('delete-split', e);
            Alert.alert('Couldn’t delete split');
          }
        },
      },
    ]);
  };
  const byDay = (i: number) => {
    const choices = scheduled.filter((t) => t.dayOfWeek === i);
    if (choices.length === 1) show(withDuration(choices[0]!));
    else if (choices.length > 1)
      Alert.alert(DAYS[i]!, undefined, [
        ...choices.map((t) => ({ text: t.name, onPress: () => show(withDuration(t)) })),
        { text: 'Cancel', style: 'cancel' },
      ]);
  };
  const work = activeWorkout?.exercises.flatMap((e) => e.sets).filter((s) => !s.isWarmup) ?? [];
  const logged = work.filter((s) => s.completed).length;
  const latest = dashboardData.latestToday;
  // The single primary action at the top of the screen
  const derived = deriveTodayState({
    estimateFor,
    active:
      hasActiveWorkout && activeWorkout
        ? {
            templateName: activeWorkout.templateName,
            templateId: activeWorkout.templateId,
            startedAt: activeWorkout.startedAt,
            loggedSets: logged,
            totalSets: work.length,
          }
        : null,
    templates: scheduled,
    workedOutToday: dashboardData.workedOutToday,
    suggestion: scheduled.some((t) => t.id === dashboardData.suggestedWorkout?.template.id)
      ? dashboardData.suggestedWorkout
      : null,
    nextWorkout: dashboardData.nextWorkout,
  });

  let today: TodayState | null = null;
  switch (derived.kind) {
    case 'resume':
      today = {
        kind: 'resume',
        completion: derived.completion,
        name: stripDayPrefix(derived.name),
        detail: work.length ? logged + ' of ' + work.length + ' working sets completed' : 'No working sets yet',
        startedAt: activeWorkout?.startedAt,
        current: activeWorkout?.exercises.find((e) => e.sets.some((s) => !s.completed && !s.isWarmup))?.name,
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
      today = { kind: 'done', next: derived.next, name: latest?.name, minutes: latest?.minutes };
      break;
  }

  const hero = derived.kind === 'start' ? scheduled.find((t) => t.id === derived.template.id) : undefined;
  const section = [styles.section, { borderColor: colors.separator }];
  return (
    <RNView style={{ flex: 1, backgroundColor: colors.background, paddingTop: insets.top }}>
      <StatusBar barStyle={dark ? 'light-content' : 'dark-content'} />
      <ScrollView
        contentInsetAdjustmentBehavior="never"
        style={{ backgroundColor: colors.background }}
        contentContainerStyle={[styles.content, { paddingBottom: 96 + insets.bottom }]}
      >
        <RNView style={styles.row}>
          <Text style={[Typography.callout, { flex: 1, color: colors.textSecondary }]}>
            {getGreeting(new Date())}
          </Text>
          <Pressable
            style={styles.iconButton}
            accessibilityRole="button"
            accessibilityLabel="Settings"
            onPress={() => router.push('/settings')}
          >
            <Ionicons name="settings-outline" size={23} color={colors.textSecondary} />
          </Pressable>
        </RNView>
        {today && (
          <RNView style={{ marginTop: 20 }}>
            <TodayCard state={today}>
              {hero ? (
                <PlanPreview key={hero.id} template={withDuration(hero)} unit={unit} />
              ) : today.kind === 'done' && latest ? (
                <SessionRecap id={latest.id} key={latest.id} />
              ) : null}
            </TodayCard>
          </RNView>
        )}
        {!!scheduled.length && (
          <RNView style={section}>
            <WeekStrip
              workoutCount={dashboardData.thisWeek.workoutCount}
              plannedDays={plannedDays}
              workoutDays={dashboardData.thisWeek.workoutDays}
              onDay={byDay}
            />
          </RNView>
        )}
        {split && (
          <RNView style={section}>
            <TemplateGroup
              key={split.id}
              title={split.name}
              templates={split.templates.map(withDuration)}
              completed={dashboardData.completedTemplateIds}
              onPreview={show}
              onSwitch={splits.length > 1 ? switchSplit : undefined}
              onDelete={removeSplit}
              onCopySplit={() => duplicate('split', split.id, split.name)}
              onOptions={options}
              onEdit={() => router.push({ pathname: '/workout/edit-split', params: { splitId: split.id } })}
            />
          </RNView>
        )}
        {!!standaloneTemplates.length && (
          <RNView style={section}>
            <TemplateGroup
              title="Other Workouts"
              countNoun="workouts"
              templates={standaloneTemplates.map(withDuration)}
              onPreview={show}
              onOptions={options}
              onEdit={() => router.push({ pathname: '/workout/edit-split', params: { standalone: '1' } })}
            />
          </RNView>
        )}
        {!hasActiveWorkout && (
          <RNView style={section}>
            <EmptyWorkoutRow />
          </RNView>
        )}
      </ScrollView>
      <Modal
        onDismiss={startAfterPreview}
        visible={!!preview}
        presentationStyle="pageSheet"
        animationType="slide"
        onRequestClose={() => show(null)}
      >
        {preview && (
          <ScrollView
            style={{ backgroundColor: colors.background }}
            contentContainerStyle={[styles.content, { paddingBottom: 64 }]}
          >
            <RNView style={[styles.row, { marginBottom: 20 }]}>
              <Text style={[Typography.headline, { flex: 1 }]}>Workout preview</Text>
              <Pressable
                accessibilityLabel="Close preview"
                accessibilityRole="button"
                style={styles.iconButton}
                onPress={() => show(null)}
              >
                <Ionicons name="close-circle" size={26} color={colors.textSecondary} />
              </Pressable>
            </RNView>
            <PlanPreview key={preview.id} template={preview} unit={unit} expanded />
            {!hasActiveWorkout || preview.id === activeTemplateId ? (
              <Button
                title={hasActiveWorkout ? 'Resume Workout' : 'Start Workout'}
                fullWidth
                style={{ marginTop: 22, minHeight: 54 }}
                onPress={() => {
                  pendingStart.current = preview.id;
                  show(null);
                  if (Platform.OS !== 'ios') startAfterPreview();
                }}
              />
            ) : (
              <Text style={{ marginTop: 20, color: colors.textSecondary }}>
                Finish your current workout before starting another.
              </Text>
            )}
          </ScrollView>
        )}
      </Modal>
    </RNView>
  );
}
const styles = StyleSheet.create({
  container: { flex: 1 },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  errorTitle: Typography.title3,
  content: { paddingHorizontal: 20, paddingTop: 10 },
  section: { marginTop: 26, paddingTop: 20, borderTopWidth: StyleSheet.hairlineWidth },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  training: { borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, paddingLeft: 12, gap: 2 },
  day: { width: 44, minHeight: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  iconButton: { height: 44, width: 44, alignItems: 'center', justifyContent: 'center' },
});
