import { StyleSheet, ScrollView, Pressable, ActivityIndicator, Alert, View as RNView } from 'react-native';
import { useRef, useState } from 'react';
import { exportData } from '@/utils/exportData';
import { pickBackup, restoreBackup, BackupError } from '@/utils/importData';
import { pickStrongImport, applyStrongImport, StrongImportError } from '@/utils/strongImport';
import { useActiveWorkoutContext } from '@/contexts/ActiveWorkoutContext';
import { Text, View, useColors } from '@/components/Themed';
import { useSettings, WeightUnit } from '@/hooks/useSettings';
import { useTheme } from '@/contexts/ThemeContext';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Card, SegmentedControl, SheetHeader, Button, Skeleton, CardBones } from '@/components/ui';
import { Typography } from '@/constants/Typography';
import { Spacing, Radius, Layout } from '@/constants/Spacing';
import { logError } from '@/utils/errorLog';
import Constants from 'expo-constants';

export function versionLabel(): string {
  const version = Constants.expoConfig?.version ?? 'unknown';
  if (__DEV__) return `Iron Workout ${version} · development`;
  const built = Constants.expoConfig?.extra?.buildDate;
  const date = typeof built === 'string' ? new Date(built) : null;
  if (!date || Number.isNaN(date.getTime())) return `Iron Workout ${version}`;
  return `Iron Workout ${version} · built ${date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}`;
}

/** Fixed for the life of the app process. */
const VERSION_LABEL = versionLabel();

type Theme = 'light' | 'dark' | 'system';

const REST_OPTIONS = [
  { label: '60s', value: 60 },
  { label: '90s', value: 90 },
  { label: '120s', value: 120 },
  { label: '180s', value: 180 },
];

export default function SettingsScreen() {
  const router = useRouter();
  const hasLoadedRef = useRef(false);
  const colors = useColors();
  const {
    settings,
    loading,
    error,
    updateWeightUnit,
    updateDefaultRestSeconds,
    refetch: refetchSettings,
  } = useSettings();
  const { theme, setTheme } = useTheme();
  const { hasActiveWorkout } = useActiveWorkoutContext();
  const [exporting, setExporting] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [picking, setPicking] = useState(false);
  const [importing, setImporting] = useState(false);
  const busy = exporting || restoring || picking || importing;

  const handleStrongImport = async () => {
    if (hasActiveWorkout) {
      Alert.alert('Workout in progress', 'Finish or discard your current workout before importing.');
      return;
    }
    if (busy) return;
    let plan;
    try {
      setPicking(true);
      plan = await pickStrongImport();
    } catch (e) {
      logError('strong-read', e);
      Alert.alert(
        'Couldn’t read file',
        e instanceof StrongImportError ? e.message : 'That file couldn’t be opened. Choose the CSV from Strong’s Export Data.'
      );
      return;
    } finally {
      setPicking(false);
    }
    if (!plan) return;

    const { summary } = plan;
    const plural = (n: number, word: string) => `${n.toLocaleString()} ${n === 1 ? word : `${word}s`}`;
    const month = (d: Date | null) => (d ? d.toLocaleDateString('en-US', { month: 'short', year: 'numeric' }) : '');
    if (summary.workouts === 0) {
      Alert.alert('Nothing to import', `All ${plural(summary.alreadyInApp, 'workout')} in this file are already in Iron Workout.`);
      return;
    }
    const skippedSets = summary.skipped.typoReps + summary.skipped.badRows;
    const notes = [
      summary.newExercises.length > 0
        ? `${plural(summary.newExercises.length, 'new exercise')} will be added: ${summary.newExercises.slice(0, 8).join(', ')}${summary.newExercises.length > 8 ? ` and ${summary.newExercises.length - 8} more` : ''}.`
        : null,
      summary.alreadyInApp > 0 ? `${plural(summary.alreadyInApp, 'workout')} on days already in Iron Workout will be skipped.` : null,
      summary.warmups > 0 ? `${plural(summary.warmups, 'warm-up set')} will be marked as warm-ups.` : null,
      skippedSets > 0
        ? `${plural(skippedSets, 'row')} skipped (${summary.skipped.typoReps} with over 50 reps, ${summary.skipped.badRows} empty or unreadable).`
        : null,
    ].filter(Boolean).join('\n\n');

    Alert.alert(
      'Import from Strong?',
      `${plural(summary.workouts, 'workout')} and ${plural(summary.sets, 'set')}, ${month(summary.firstDate)} to ${month(summary.lastDate)}. Nothing already in the app is changed.${notes ? `\n\n${notes}` : ''}`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Import',
          onPress: async () => {
            setImporting(true);
            // Let the spinner render before the synchronous import blocks the JS thread
            await new Promise(resolve => setTimeout(resolve, 50));
            try {
              applyStrongImport(plan);
            } catch (e) {
              logError('strong-import', e);
              setImporting(false);
              Alert.alert('Import failed', 'Nothing was changed. Please try again.');
              return;
            }
            setImporting(false);
            Alert.alert('Import complete', `${plural(summary.workouts, 'workout')} from Strong are now in History and Insights.`);
          },
        },
      ]
    );
  };

  const handleRestore = async () => {
    if (hasActiveWorkout) {
      Alert.alert('Workout in progress', 'Finish or discard your current workout before restoring a backup.');
      return;
    }
    if (picking) return;
    let backup;
    try {
      setPicking(true);
      backup = await pickBackup();
    } catch (e) {
      logError('backup-read', e);
      Alert.alert(
        'Couldn’t read backup',
        e instanceof BackupError ? e.message : 'That file couldn’t be opened. Choose an Iron Workout export (.json).'
      );
      return;
    } finally {
      setPicking(false);
    }
    if (!backup) return;

    const parsed = backup;
    const from = parsed.exportedAt
      ? parsed.exportedAt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
      : 'an unknown date';
    const workouts = parsed.sessions.filter(sess => sess.completedAt).length;
    const details = [
      `${workouts} ${workouts === 1 ? 'workout' : 'workouts'}`,
      `${parsed.meals.length} ${parsed.meals.length === 1 ? 'meal' : 'meals'}`,
      `${parsed.templates.length} ${parsed.templates.length === 1 ? 'template' : 'templates'}`,
    ].join(', ');
    const notes = [
      parsed.meals.length > 0 ? 'Meal photos aren’t included in backups.' : null,
      parsed.skipped > 0 ? `${parsed.skipped} ${parsed.skipped === 1 ? 'entry' : 'entries'} (unfinished workouts or unknown exercises) will be skipped.` : null,
    ].filter(Boolean).join(' ');

    Alert.alert(
      'Replace all data?',
      `This backup from ${from} has ${details}. Everything currently in the app will be replaced.${notes ? `\n\n${notes}` : ''}`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Replace',
          style: 'destructive',
          onPress: async () => {
            setRestoring(true);
            // Let the spinner render before the synchronous restore blocks the JS thread
            await new Promise(resolve => setTimeout(resolve, 50));
            try {
              restoreBackup(parsed);
            } catch (e) {
              logError('restore', e);
              setRestoring(false);
              Alert.alert('Restore failed', 'Nothing was changed. Please try again.');
              return;
            }
            // The data is committed; applying the theme is best-effort
            try {
              if (parsed.settings) await setTheme(parsed.settings.theme);
            } catch (e) {
              logError('theme-apply', e);
            }
            void refetchSettings();
            setRestoring(false);
            Alert.alert('Backup restored', 'Your workouts, meals and settings are back.');
          },
        },
      ]
    );
  };

  const handleExport = async () => {
    try {
      setExporting(true);
      await exportData();
    } catch (e) {
      Alert.alert('Couldn’t export your data', 'Please try again.');
      logError('export', e);
    } finally {
      setExporting(false);
    }
  };

  // The sheet header stays in every state, so Done always works
  const header = <SheetHeader title="Settings" right={{ label: 'Done', onPress: () => router.back(), emphasis: true }} />;

  // The skeleton is for the first load only: a later refetch (after a restore) keeps the screen
  if (!loading) hasLoadedRef.current = true;
  if (loading && !hasLoadedRef.current) {
    return (
      <View style={[styles.container, { backgroundColor: colors.groupedBackground }]}>
        {header}
        <View style={styles.contentContainer}>
          <Skeleton>
            <CardBones rows={2} />
            <CardBones rows={3} />
          </Skeleton>
        </View>
      </View>
    );
  }

  if (error) {
    return (
      <View style={[styles.container, { backgroundColor: colors.groupedBackground }]}>
        {header}
        <View style={styles.errorContainer}>
          <Text style={[styles.errorText, { color: colors.text }]}>Couldn’t load settings</Text>
          <Button title="Try Again" variant="secondary" onPress={() => void refetchSettings()} style={styles.retry} />
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.groupedBackground }]}>
      {header}

      <ScrollView
        style={styles.content}
        contentContainerStyle={styles.contentContainer}
      >
        {/* Units Section */}
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>
            UNITS
          </Text>
          <Card variant="filled" style={styles.card}>
            <Text style={[styles.settingLabel, { color: colors.text }]}>
              Weight Unit
            </Text>
            <SegmentedControl<WeightUnit>
              options={[
                { label: 'kg', value: 'kg' },
                { label: 'lbs', value: 'lbs' },
              ]}
              selectedValue={settings.weightUnit as WeightUnit}
              onValueChange={updateWeightUnit}
              style={styles.segmentedControl}
            />
          </Card>
        </View>

        {/* Rest Timer Section */}
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>
            REST TIMER
          </Text>
          <Card variant="filled" style={styles.card}>
            <Text style={[styles.settingLabel, { color: colors.text }]}>
              Default Rest Time
            </Text>
            <SegmentedControl
              options={REST_OPTIONS.map(opt => ({
                label: opt.label,
                value: String(opt.value)
              }))}
              selectedValue={String(settings.defaultRestSeconds)}
              onValueChange={(value) => updateDefaultRestSeconds(Number(value))}
              style={styles.segmentedControl}
            />
          </Card>
        </View>

        {/* Appearance Section */}
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>
            APPEARANCE
          </Text>
          <Card variant="filled" style={styles.card}>
            <Text style={[styles.settingLabel, { color: colors.text }]}>
              Theme
            </Text>
            <SegmentedControl
              options={[
                { label: 'System', value: 'system' as Theme },
                { label: 'Light', value: 'light' as Theme },
                { label: 'Dark', value: 'dark' as Theme },
              ]}
              selectedValue={theme}
              onValueChange={setTheme}
              style={styles.segmentedControl}
            />
          </Card>
        </View>

        {/* Data Section */}
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>
            DATA
          </Text>
          <Card variant="filled" style={styles.card} padding="none">
            <Pressable
              onPress={handleExport}
              disabled={busy}
              style={({ pressed }) => [styles.actionRow, pressed && { backgroundColor: colors.fillPrimary }]}
              accessibilityRole="button"
              accessibilityHint="Saves all your data to a JSON file you can share"
            >
              <Ionicons name="share-outline" size={20} color={colors.textSecondary} />
              <Text style={[styles.actionText, { color: colors.text }]}>Export Data</Text>
              {exporting ? (
                <ActivityIndicator size="small" color={colors.textSecondary} />
              ) : (
                <Ionicons name="chevron-forward" size={18} color={colors.textTertiary} />
              )}
            </Pressable>
            <RNView style={[styles.rowSeparator, { backgroundColor: colors.separator }]} />
            <Pressable
              onPress={() => void handleRestore()}
              disabled={busy}
              style={({ pressed }) => [styles.actionRow, pressed && { backgroundColor: colors.fillPrimary }]}
              accessibilityRole="button"
              accessibilityHint="Replaces all data with an Iron Workout export"
            >
              <Ionicons name="download-outline" size={20} color={colors.textSecondary} />
              <Text style={[styles.actionText, { color: colors.text }]}>Restore from Backup</Text>
              {restoring ? (
                <ActivityIndicator size="small" color={colors.textSecondary} />
              ) : (
                <Ionicons name="chevron-forward" size={18} color={colors.textTertiary} />
              )}
            </Pressable>
            <RNView style={[styles.rowSeparator, { backgroundColor: colors.separator }]} />
            <Pressable
              onPress={() => void handleStrongImport()}
              disabled={busy}
              style={({ pressed }) => [styles.actionRow, pressed && { backgroundColor: colors.fillPrimary }]}
              accessibilityRole="button"
              accessibilityHint="Adds your workout history from a Strong CSV export"
            >
              <Ionicons name="document-text-outline" size={20} color={colors.textSecondary} />
              <Text style={[styles.actionText, { color: colors.text }]}>Import from Strong</Text>
              {importing ? (
                <ActivityIndicator size="small" color={colors.textSecondary} />
              ) : (
                <Ionicons name="chevron-forward" size={18} color={colors.textTertiary} />
              )}
            </Pressable>
          </Card>
          <Text style={[styles.footnote, { color: colors.textSecondary }]}>
            Backups include workouts, templates, meals and settings. Meal photos stay on this phone. Strong imports add workouts and never change what’s already here.
          </Text>
        </View>

        {/* Change Log Section */}
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>
            CHANGE LOG
          </Text>
          <Card variant="filled" style={styles.card} padding="none">
            <Pressable
              onPress={() => router.push('/changelog')}
              style={({ pressed }) => [styles.actionRow, pressed && { backgroundColor: colors.fillPrimary }]}
              accessibilityRole="button"
              accessibilityHint="Shows what changed in each version"
            >
              <Ionicons name="list-outline" size={20} color={colors.textSecondary} />
              <Text style={[styles.actionText, { color: colors.text }]}>Change Log</Text>
              <Ionicons name="chevron-forward" size={18} color={colors.textTertiary} />
            </Pressable>
          </Card>
        </View>

        {/* Troubleshooting Section */}
        <View style={[styles.section, styles.lastSection]}>
          <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>
            TROUBLESHOOTING
          </Text>
          <Card variant="filled" style={styles.card} padding="none">
            <Pressable
              onPress={() => router.push('/error-log')}
              style={({ pressed }) => [styles.actionRow, pressed && { backgroundColor: colors.fillPrimary }]}
              accessibilityRole="button"
              accessibilityHint="Shows errors the app has recorded on this phone"
            >
              <Ionicons name="document-text-outline" size={20} color={colors.textSecondary} />
              <Text style={[styles.actionText, { color: colors.text }]}>Error Log</Text>
              <Ionicons name="chevron-forward" size={18} color={colors.textTertiary} />
            </Pressable>
          </Card>
        </View>

        <Text
          style={[styles.versionText, { color: colors.textTertiary }]}
          accessibilityLabel={VERSION_LABEL.replace(' · ', ', ')}
        >
          {VERSION_LABEL}
        </Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.xl,
  },
  retry: {
    marginTop: Spacing.lg,
  },
  errorText: {
    ...Typography.body,
    textAlign: 'center',
  },
  content: {
    flex: 1,
  },
  contentContainer: {
    padding: Spacing.lg,
    paddingTop: Spacing.xl,
  },
  section: {
    marginBottom: Spacing.xxl,
  },
  sectionTitle: {
    ...Typography.footnote,
    fontWeight: '600',
    letterSpacing: 0.5,
    marginBottom: Spacing.sm,
    marginLeft: Spacing.lg,
  },
  card: {
    borderRadius: Radius.large,
  },
  settingLabel: {
    ...Typography.body,
    marginBottom: Spacing.md,
  },
  segmentedControl: {
    marginTop: Spacing.xs,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    minHeight: 52,
    paddingHorizontal: Spacing.lg,
  },
  rowSeparator: {
    height: StyleSheet.hairlineWidth,
    marginLeft: Spacing.lg + 20 + Spacing.md,
  },
  footnote: {
    ...Typography.footnote,
    marginTop: Spacing.sm,
    marginHorizontal: Spacing.lg,
  },
  lastSection: {
    marginBottom: Spacing.md,
  },
  versionText: {
    ...Typography.footnote,
    textAlign: 'center',
    marginBottom: Spacing.xxl,
  },
  actionText: {
    ...Typography.body,
    flex: 1,
  },
});
