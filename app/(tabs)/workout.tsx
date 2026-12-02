import { useState, useCallback, useRef } from 'react';
import { StyleSheet, ScrollView, Pressable, ActivityIndicator, Alert, View as RNView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text, View, useColors } from '@/components/Themed';
import { useWorkoutSplits, useWorkoutMutations, TemplateWithDetails, SplitWithTemplates } from '@/hooks/useWorkoutTemplates';
import { useWorkoutDashboard } from '@/hooks/useWorkoutDashboard';
import { useActiveWorkoutContext } from '@/contexts/ActiveWorkoutContext';
import { useRouter, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Button, SwipeableRow } from '@/components/ui';
import { TodayCard, TodayState, WeekStrip, deriveTodayState } from '@/components/dashboard';
import { Typography, TextStyles } from '@/constants/Typography';
import { Spacing, Radius, Layout } from '@/constants/Spacing';
import { haptics } from '@/utils/haptics';
import { formatLastPerformed } from '@/utils/dates';
import { logError } from '@/utils/errorLog';

const DAY_ABBREVIATIONS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const ROW_ICON_SIZE = 22;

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
      <Pressable
        onPress={() => {
          haptics.tap();
          router.push(`/workout/edit-template?templateId=${template.id}`);
        }}
        // Edits the plan only; tapping the row starts the workout
        style={({ pressed }) => [styles.editButton, pressed && { backgroundColor: colors.fillPrimary }]}
        accessibilityRole="button"
        accessibilityLabel={`Edit ${template.name}`}
        accessibilityHint="Changes the exercises without starting the workout"
      >
        <Text maxFontSizeMultiplier={Layout.maxLabelFontScale} style={[styles.editText, { color: colors.tint }]}>
          Edit
        </Text>
      </Pressable>
      {!isLast && <RNView style={[styles.rowSeparator, { backgroundColor: colors.separator }]} />}
    </RNView>
  );
}

function TemplateGroup({
  title,
  description,
  templates,
  onDeleteTemplate,
  onDeleteGroup,
}: {
  title: string;
  description?: string | null;
  templates: TemplateWithDetails[];
  onDeleteTemplate: (id: string) => void;
  onDeleteGroup?: () => void;
}) {
  const [expanded, setExpanded] = useState(true);
  const colors = useColors();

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
          accessibilityLabel={title}
        >
          <Text style={[styles.groupName, { color: colors.text }]}>{title}</Text>
          {description ? (
            <Text style={[styles.groupDescription, { color: colors.textSecondary }]}>{description}</Text>
          ) : null}
        </Pressable>
        {onDeleteGroup && (
          <Pressable
            onPress={onDeleteGroup}
            style={styles.iconButton}
            accessibilityRole="button"
            accessibilityLabel={`Delete ${title}`}
          >
            <Ionicons name="trash-outline" size={18} color={colors.textSecondary} />
          </Pressable>
        )}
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
  const { deleteWorkoutSplit, deleteWorkoutTemplate } = useWorkoutMutations();
  const { hasActiveWorkout, activeWorkout } = useActiveWorkoutContext();

  useFocusEffect(
    useCallback(() => {
      refetch();
      refetchDashboard();
    }, [refetch, refetchDashboard])
  );

  const reload = () => {
    refetch();
    refetchDashboard();
  };

  const handleDeleteSplit = (split: SplitWithTemplates) => {
    haptics.warning();
    Alert.alert(
      `Delete ${split.name}?`,
      `Its ${split.templates.length} ${split.templates.length === 1 ? 'workout' : 'workouts'} will be deleted too. Your logged history stays.`,
      [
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
              Alert.alert('Couldn’t delete split', 'Please try again.');
            }
          },
        },
      ]
    );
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
          onDeleteGroup={() => handleDeleteSplit(split)}
        />
      ))}

      {standaloneTemplates.length > 0 && (
        <TemplateGroup
          title="Other Workouts"
          templates={standaloneTemplates}
          onDeleteTemplate={handleDeleteTemplate}
        />
      )}

      <RNView style={[styles.moreGroup, { backgroundColor: colors.card, borderColor: colors.separator }]}>
        {[
          { label: 'Start Empty Workout', icon: 'add-circle-outline' as const, route: '/workout/empty' as const },
          { label: 'New Split', icon: 'albums-outline' as const, route: '/workout/create-split' as const },
        ].map((item, i) => (
          <Pressable
            key={item.label}
            onPress={() => {
              haptics.tap();
              router.push(item.route);
            }}
            style={({ pressed }) => [styles.moreRow, pressed && { backgroundColor: colors.fillPrimary }]}
            accessibilityRole="button"
            accessibilityLabel={item.label}
          >
            <Ionicons name={item.icon} size={ROW_ICON_SIZE} color={colors.textSecondary} />
            <Text style={[styles.moreLabel, { color: colors.text }]}>{item.label}</Text>
            <Ionicons name="chevron-forward" size={18} color={colors.textTertiary} />
            {i === 0 && <RNView style={[styles.moreSeparator, { backgroundColor: colors.separator }]} />}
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
  moreGroup: {
    borderRadius: Radius.large,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  moreRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    minHeight: 52,
    paddingHorizontal: Spacing.lg,
  },
  moreLabel: { ...Typography.body, flex: 1 },
  moreSeparator: {
    position: 'absolute',
    left: Spacing.lg + ROW_ICON_SIZE + Spacing.md,
    right: 0,
    bottom: 0,
    height: StyleSheet.hairlineWidth,
  },
});
