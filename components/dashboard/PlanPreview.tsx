import React, { useMemo, useState, useSyncExternalStore } from 'react';
import { View, Pressable, StyleSheet, useWindowDimensions } from 'react-native';
import { Text, useColors } from '@/components/Themed';
import { Ionicons } from '@expo/vector-icons';
import { Typography as T } from '@/constants/Typography';
import { MUSCLE_LABELS } from '@/constants/Labels';
import { UpperGuide } from '@/components/workout/UpperGuide';
import { upperGuide } from '@/utils/upperGuides';
import { getPreferences, subscribePreferences } from '@/utils/personalisation';
import { suggestNextWeight } from '@/utils/progression';
import { useNextSessionProgress } from '@/hooks/useNextSessionProgress';
import { useWorkoutDetails } from '@/hooks/useWorkoutHistory';
import { convertWeight, type WeightUnit } from '@/hooks/useSettings';
import type { TemplateWithDetails } from '@/hooks/useWorkoutTemplates';
import { fetchTemplateExercisesWithDetails, fetchLastSessionSets } from '@/db/queries';
import { loadExercisePreferencesSafe, toExerciseSettings } from '@/db/exercisePreferences';
import { startingRows } from '@/utils/templateTargets';
import { stripDayPrefix } from '@/utils/nextWorkout';
import { logError } from '@/utils/errorLog';

function planRows(id: string) {
  try {
    const plan = fetchTemplateExercisesWithDetails(id);
    const ids = plan.map((e) => e.exerciseId);
    const previous = fetchLastSessionSets(ids);
    const prefs = loadExercisePreferencesSafe(ids, (e) => logError('preview-preferences', e));
    return plan.map((e) => ({
      ...e,
      unit: toExerciseSettings(prefs.get(e.exerciseId)).weightUnitOverride,
      count: startingRows(e.targetSets, previous.get(e.exerciseId) ?? []).working,
    }));
  } catch (e) {
    logError('workout-preview', e);
    return null;
  }
}

export function PlanPreview({
  template,
  unit,
  expanded = false,
}: {
  template: TemplateWithDetails;
  unit: WeightUnit;
  expanded?: boolean;
}) {
  const c = useColors();
  const [open, toggle] = useState(expanded);
  const rows = useMemo(() => planRows(template.id), [template]);
  const { progress, loaded } = useNextSessionProgress(open ? template.id : null);
  useSyncExternalStore(subscribePreferences, getPreferences);
  const count = rows?.reduce((sum, e) => sum + e.count, 0);
  const muscles = template.muscles?.map((m) => MUSCLE_LABELS[m] ?? m).join(' · ');
  return (
    <View style={{ gap: 6 }}>
      <View style={styles.row}>
        <Text
          accessibilityRole="header"
          style={[T.largeTitle, { fontSize: 36, lineHeight: 43, letterSpacing: -0.7, flexShrink: 1 }]}
        >
          {stripDayPrefix(template.name)}
        </Text>
        {!!template.minutes && (
          <Text style={[T.headline, { color: c.textSecondary }]}>~{template.minutes} min</Text>
        )}
      </View>
      {!!muscles && <Text style={[T.callout, { color: c.textSecondary }]}>{muscles}</Text>}
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        disabled={!rows?.length}
        accessibilityLabel="Exercise preview"
        onPress={() => toggle((v) => !v)}
        style={[styles.row, { minHeight: 44 }]}
      >
        <Text style={[T.subhead, { flexShrink: 1 }]}>
          {template.exerciseCount} {template.exerciseCount === 1 ? 'exercise' : 'exercises'}
          {count != null ? ' · ' + count + ' working set' + (count === 1 ? '' : 's') : ''}
        </Text>
        {!!rows?.length && (
          <Ionicons name={open ? 'chevron-up' : 'chevron-down'} color={c.textSecondary} size={18} />
        )}
      </Pressable>
      {open &&
        rows?.map((e) => {
          const p = progress.find((r) => r.exerciseId === e.exerciseId);
          const u = e.unit ?? unit;
          const kg = p?.currentWeight;
          const next =
            kg != null && p?.readyToIncrease ? suggestNextWeight(kg, e.equipment, u, e.exerciseId) : null;
          const side = upperGuide(e.exerciseId, e.name)?.[0] === 'hammer-strength-iso-lateral-row';
          const load = next?.display ?? (kg != null && kg > 0 ? convertWeight(kg, u) : null);
          return (
            <View key={e.id} style={[styles.row, styles.line, { borderColor: c.separator }]}>
              <View style={{ flex: 1 }}>
                <UpperGuide id={e.exerciseId} name={e.name}>
                  <Text style={T.subhead}>{e.name}</Text>
                </UpperGuide>
              </View>
              <View style={{ alignItems: 'flex-end', maxWidth: '46%' }}>
                <Text style={T.subhead}>
                  {e.count} {e.count === 1 ? 'set' : 'sets'}
                </Text>
                {load != null ? (
                  <Text style={[T.footnote, { color: c.textSecondary }]}>
                    {next ? 'Target' : 'Last'} {load} {u}
                    {side ? ' / side' : ''}
                  </Text>
                ) : !loaded ? (
                  <Text style={T.footnote}>…</Text>
                ) : null}
              </View>
            </View>
          );
        })}
    </View>
  );
}

export function SessionRecap({ id }: { id: string }) {
  const [open, toggle] = useState(false);
  const { width, fontScale } = useWindowDimensions();
  const stacked = width < 350 || fontScale > 1.3;
  const { details, loading, error } = useWorkoutDetails(open ? id : null);
  const c = useColors();
  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => toggle((v) => !v)}
        style={[styles.row, { minHeight: 48 }]}
      >
        <Text style={[T.headline, { color: c.tint }]}>{open ? 'Hide summary' : 'View Workout Summary'}</Text>
        <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={18} color={c.tint} />
      </Pressable>
      {open &&
        (loading || error || !details?.length ? (
          <Text>{error ? 'Couldn’t load summary' : loading ? 'Loading…' : 'No sets recorded'}</Text>
        ) : (
          <View style={[styles.summary, { backgroundColor: c.card, borderColor: c.separator }]}>
            {!stacked && (
              <View
                style={[styles.summaryRow, { minHeight: 38 }]}
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
              >
                <Text style={[T.footnote, { flex: 1, color: c.textSecondary }]}>Exercise</Text>
                {['Sets', 'Reps'].map((label) => (
                  <Text key={label} style={[T.footnote, styles.metric, { color: c.textSecondary }]}>
                    {label}
                  </Text>
                ))}
              </View>
            )}
            {details.map((e, i) => {
              const sets = e.sets.filter((s) => !s.isWarmup);
              const reps = sets.reduce((n, s) => n + s.reps, 0);
              const total =
                sets.length +
                (sets.length === 1 ? ' set' : ' sets') +
                ' · ' +
                reps +
                (reps === 1 ? ' rep' : ' reps');
              return (
                <View
                  key={e.exerciseId}
                  accessible
                  accessibilityLabel={e.name + ', ' + total}
                  style={[
                    stacked ? { gap: 4 } : styles.summaryRow,
                    styles.summaryLine,
                    { borderColor: c.separator },
                    stacked && i === 0 && { borderTopWidth: 0 },
                  ]}
                >
                  <Text style={[T.subhead, !stacked && { flex: 1 }, { fontFamily: 'DMSans-Medium' }]}>
                    {e.name}
                  </Text>
                  {stacked ? (
                    <Text style={[T.subhead, { color: c.textSecondary }]}>{total}</Text>
                  ) : (
                    <>
                      <Text style={[T.headline, styles.metric]}>{sets.length}</Text>
                      <Text style={[T.headline, styles.metric]}>{reps}</Text>
                    </>
                  )}
                </View>
              );
            })}
          </View>
        ))}
    </View>
  );
}
const styles = StyleSheet.create({
  summary: { borderRadius: 18, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 16, marginTop: 4 },
  summaryRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  summaryLine: { borderTopWidth: StyleSheet.hairlineWidth, minHeight: 48, paddingVertical: 11 },
  metric: { width: 48, textAlign: 'center', fontVariant: ['tabular-nums'] },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  line: { borderTopWidth: StyleSheet.hairlineWidth, minHeight: 54, paddingVertical: 6 },
});
