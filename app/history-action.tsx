import { Pair } from '@/components/charts/Compact';
import { useMemo, useRef, useState } from 'react';
import { Alert, ScrollView, View, TextInput, StyleSheet } from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { Text, useColors } from '@/components/Themed';
import { Button } from '@/components/ui';
import { resolveSetValues, shownWeight } from '@/components/workout/SetInput';
import { useActiveWorkoutContext } from '@/contexts/ActiveWorkoutContext';
import { loadExercisePreferencesSafe, toExerciseSettings } from '@/db/exercisePreferences';
import { useWorkoutHistory, useWorkoutDetails } from '@/hooks/useWorkoutHistory';
import { useSettings, convertToKg, convertWeight, type WeightUnit } from '@/hooks/useSettings';
import { percent, priorSession, topSet } from '@/utils/historyTools';
import { formatDuration } from '@/utils/dates';
import { logError } from '@/utils/errorLog';
import { Typography } from '@/constants/Typography';
import type { ExerciseDetail, WorkoutHistoryItem, WorkoutExercise } from '@/types';

const date = (item: WorkoutHistoryItem) => item.completedAt.toLocaleDateString(undefined, { dateStyle: 'medium' });

export default function HistoryAction() {
  const { id, mode } = useLocalSearchParams<{ id: string; mode: string }>();
  const record = mode === 'record';
  const compare = mode === 'compare';
  const colors = useColors();
  const { history, loading, error } = useWorkoutHistory();
  const settings = useSettings();
  const unit = settings.settings.weightUnit as WeightUnit;
  const current = history.find(row => row.id === id);
  const previous = compare && current ? priorSession(history, current) : undefined;
  const now = useWorkoutDetails(id, 0);
  const before = useWorkoutDetails(previous?.id ?? null, 0);
  const failed = error || now.error || before.error;
  return (
    <>
      <Stack.Screen options={{ title: record ? 'Record workout' : compare ? 'Compare' : 'Repeat Workout', headerBackTitle: record ? 'Insights' : 'History', headerTintColor: colors.tint, headerStyle: { backgroundColor: colors.background }, headerTitleStyle: { color: colors.text } }} />
      <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={styles.page}
        keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets keyboardDismissMode="interactive">
        {failed ? <Text>Could not load this session. Reopen it from History.</Text> :
          loading || settings.loading || now.loading || before.loading ? <Text>Loading…</Text> :
          !current || !now.details.length ? <Text>No logged sets available.</Text> : (
            <>
              <Text style={Typography.headline}>{current.templateName}</Text>
              {record ? (
                <>
                  <Text style={{color:colors.textSecondary}}>{date(current)}</Text>
                  {now.details.map(ex => (
                    <View key={ex.exerciseId} style={[styles.card,{backgroundColor:colors.card}]}>
                      <Text style={Typography.headline}>{ex.name}</Text>
                      {ex.sets.map((set,i) => (
                        <Text key={i} style={{color:set.isPR ? colors.successText : colors.text}}>
                          {shownWeight(set.weight,unit)} {unit} × {set.reps}{set.isWarmup ? ' · Warm-up' : set.isPR ? ' · PR' : ''}
                        </Text>
                      ))}
                    </View>
                  ))}
                </>
              ) : compare ? previous ? (
                <Comparison current={current} previous={previous} unit={unit} now={now.details} before={before.details} />
              ) : <Text>No earlier matching workout yet. Repeat this session to build a comparison.</Text> : (
                <Repeat current={current} details={now.details} unit={unit} />
              )}
            </>
          )}
      </ScrollView>
    </>
  );
}

function Comparison({ current, previous, now, before, unit }: {
  current: WorkoutHistoryItem; previous: WorkoutHistoryItem;
  now: ExerciseDetail[]; before: ExerciseDetail[]; unit: WeightUnit;
}) {
  const colors = useColors();
  const volume = (kg: number) => Math.round(convertWeight(kg, unit)).toLocaleString() + ' ' + unit;
  const duration = (seconds: number) => seconds ? formatDuration(seconds) : 'Unknown';
  const minutes = Math.floor(current.durationSeconds / 60) - Math.floor(previous.durationSeconds / 60);
  const setText = (set: ReturnType<typeof topSet>) => set ? shownWeight(set.weight, unit) + ' ' + unit + ' × ' + set.reps : '—';
  function difference(delta: number, suffix: string) {
    if (!delta) return null;
    return (
      <Text style={[Typography.footnote, { color: delta > 0 ? colors.successText : colors.error }]}>
        {delta > 0 ? '↑ +' : '↓ '}{delta} {suffix}
      </Text>
    );
  }
  function line(label: string, old: string, value: string, delta: number, change = '', extra?: React.ReactNode) {
    return (
      <View key={label} style={[styles.card, { backgroundColor: colors.card }]}>
        <Text style={Typography.headline}>{label}</Text>
        <View style={styles.row}>
          <Text style={[Typography.subhead, { color: colors.textSecondary }]}>{old} → </Text>
          <Text style={Typography.subhead}>{value}</Text>
          {!!change && <Text style={[Typography.footnote, { marginLeft: 'auto', color: delta > 0 ? colors.successText : delta < 0 ? colors.error : colors.textSecondary }]}>
            {delta > 0 ? '↑ ' : delta < 0 ? '↓ ' : ''}{change}
          </Text>}
        </View>
        {extra}
      </View>
    );
  }
  const records = now.filter(ex => ex.isPR).map(ex => ex.name);
  return (
    <>
      <Text style={{ color: colors.textSecondary }}>{date(previous)} → {date(current)}</Text>
      <Text style={[Typography.footnote,{color:colors.textSecondary}]}>Previous above · Current below</Text>
      {line('Volume', volume(previous.totalVolume), volume(current.totalVolume), current.totalVolume - previous.totalVolume,
        percent(current.totalVolume, previous.totalVolume) ?? 'New baseline', <Pair previous={previous.totalVolume} current={current.totalVolume}/>)}
      {line('Duration', duration(previous.durationSeconds), duration(current.durationSeconds), 0,
        previous.durationSeconds && current.durationSeconds ? (minutes > 0 ? '+' : '') + minutes + ' min' : '', previous.durationSeconds && current.durationSeconds ? <Pair previous={previous.durationSeconds} current={current.durationSeconds}/> : null)}
      {line('Personal records', String(previous.prCount), String(current.prCount), 0, "", <Pair previous={previous.prCount} current={current.prCount}/>)}
      {!!records.length && <Text style={{ color: colors.successText }}>{records.join(' · ')}</Text>}
      <Text style={Typography.headline}>Heaviest working sets</Text>
      {now.map(ex => {
        const old = topSet(before.find(item => item.exerciseId === ex.exerciseId));
        const value = topSet(ex);
        const weight = old && value ? Number(shownWeight(value.weight, unit)) - Number(shownWeight(old.weight, unit)) : 0;
        const reps = old && value ? value.reps - old.reps : 0;
        const note = !value ? 'Warm-ups only' : !old ? 'New' : weight || reps ? '' : 'Same';
        return line(ex.name, setText(old), setText(value), 0, note, old && value && (<>
          <Pair previous={old.weight} current={value.weight} label="Weight"/>
          <Pair previous={old.reps} current={value.reps} label="Reps"/>
          <View style={styles.row}>
            {difference(Math.round(weight * 100) / 100, unit)}
            {difference(reps, Math.abs(reps) === 1 ? 'rep' : 'reps')}
          </View></>
        ));
      })}
      {before.filter(ex => !now.some(item => item.exerciseId === ex.exerciseId)).map(ex =>
        line(ex.name, setText(topSet(ex)), 'Skipped', 0))}
    </>
  );
}

function Repeat({ current, details, unit }: { current: WorkoutHistoryItem; details: ExerciseDetail[]; unit: WeightUnit }) {
  const router = useRouter();
  const colors = useColors();
  const { startWorkout, hasActiveWorkout, isLoading } = useActiveWorkoutContext();
  const starting = useRef(false);
  const [busy, setBusy] = useState(false);
  const prefs = useMemo(() => loadExercisePreferencesSafe(details.map(ex => ex.exerciseId),
    error => logError('repeat-preferences', error)), [details]);
  const [draft, setDraft] = useState(() => details.map(ex => {
    const settings = toExerciseSettings(prefs.get(ex.exerciseId));
    const display = settings.weightUnitOverride ?? unit;
    return { ...ex, settings, display, sets: ex.sets.map(set => ({
      weight: shownWeight(set.weight, display), reps: String(set.reps), isWarmup: set.isWarmup,
    })) };
  }));
  async function begin() {
    if (starting.current || hasActiveWorkout || isLoading) return;
    const exercises: WorkoutExercise[] = [];
    const key = 'repeat-' + Date.now();
    for (const ex of draft) {
      const id = key + '-' + ex.exerciseId;
      const sets: WorkoutExercise['sets'] = [];
      for (const [index, row] of ex.sets.entries()) {
        const values = resolveSetValues(row.weight, row.reps, undefined);
        if ('missing' in values) {
          Alert.alert('Check ' + ex.name, 'Set ' + (index + 1) + ' needs valid ' + values.missing.join(' and ') + '.');
          return;
        }
        sets.push({ id: id + '-' + index, setNumber: index + 1, weight: convertToKg(values.weight, ex.display),
          reps: values.reps, isWarmup: row.isWarmup, completed: false, dbSynced: false, rir: null });
      }
      exercises.push({ id, exerciseId: ex.exerciseId, name: ex.name, equipment: ex.equipment, settings: ex.settings, sets });
    }
    starting.current = true;
    setBusy(true);
    try {
      await startWorkout(current.templateId ?? null, current.templateName, exercises);
      router.replace({ pathname: '/workout/[id]', params: { id: current.templateId ?? 'empty' } });
    } catch (error) {
      starting.current = false;
      setBusy(false);
      logError('repeat-workout', error);
      Alert.alert('Could not start workout', 'Please try again.');
    }
  }
  return (
    <>
      <Text style={{ color: colors.textSecondary }}>From {date(current)}. Adjust weights and reps below. All sets start unchecked.</Text>
      {hasActiveWorkout && <Text style={{ color: colors.error }}>Finish or discard your active workout before starting another.</Text>}
      {draft.map((ex, i) => (
        <View key={ex.exerciseId} style={[styles.card, { backgroundColor: colors.card }]}>
          <Text style={Typography.headline}>{ex.name}</Text>
          <View style={styles.row}>
            {['Set', 'Weight (' + ex.display + ')', 'Reps'].map(title =>
              <Text key={title} style={[Typography.footnote, styles.cell, { color: colors.textSecondary }]}>{title}</Text>)}
          </View>
          {ex.sets.map((row, j) => (
            <View key={j} style={styles.row}>
              <Text style={styles.cell}>{row.isWarmup ? 'Warm-up' : j + 1}</Text>
              {(['weight', 'reps'] as const).map(field => (
                <TextInput key={field} value={row[field]} selectTextOnFocus
                  accessibilityLabel={ex.name + ' set ' + (j + 1) + ' ' + field}
                  keyboardType={field === 'weight' ? 'decimal-pad' : 'number-pad'}
                  style={[Typography.body, styles.cell, styles.input, { backgroundColor: colors.fillPrimary, color: colors.text }]}
                  onChangeText={text => setDraft(prev => prev.map((item, a) => a !== i ? item : {
                    ...item, sets: item.sets.map((set, b) => b === j ? { ...set, [field]: text } : set),
                  }))} />
              ))}
            </View>
          ))}
        </View>
      ))}
      <Button title="Start Workout" onPress={begin} disabled={busy || hasActiveWorkout || isLoading} />
    </>
  );
}

const styles = StyleSheet.create({
  page: { padding: 16, gap: 12, paddingBottom: 60 },
  card: { padding: 14, borderRadius: 16, gap: 8 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' },
  cell: { flex: 1, textAlign: 'center' },
  input: { minHeight: 44, borderRadius: 10 },
});
