import React, { useEffect, useState } from 'react';
import { View, StyleSheet } from 'react-native';

import { Text, useColors } from '@/components/Themed';
import { Button } from '@/components/ui';
import { Typography as T } from '@/constants/Typography';
import type { NextWorkoutNote } from '@/utils/nextWorkout';
import { formatElapsed } from './deriveTodayState';

export type TodayState =
  | {
      kind: 'resume';
      completion?: number;
      name: string;
      detail: string;
      startedAt?: Date;
      current?: string;
      onPress: () => void;
    }
  | { kind: 'start'; name: string; context?: string; restUntil?: string; detail: string; onPress: () => void }
  | { kind: 'done'; next: NextWorkoutNote | null; name?: string; minutes?: number | null }
  | { kind: 'setup'; onPress: () => void };

function Elapsed({ start }: { start: Date }) {
  const [, tick] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => tick((t) => t + 1), 15000);
    return () => clearInterval(timer);
  }, []);
  return <Text style={[T.headline, { color: useColors().textSecondary }]}>{formatElapsed(start)}</Text>;
}

export function TodayCard({ state, children }: { state: TodayState; children?: React.ReactNode }) {
  const c = useColors();
  const muted = [T.callout, { color: c.textSecondary }];
  const action = { minHeight: 54, marginTop: 12, borderRadius: 15 };
  const title = [
    T.largeTitle,
    { fontSize: 36, lineHeight: 43, letterSpacing: -0.7, flexShrink: 1, color: c.text },
  ];
  if (state.kind === 'start')
    return (
      <View style={{ gap: 5 }}>
        <Text style={[T.footnote, { color: c.tint, fontWeight: '600' }]}>
          {state.restUntil
            ? 'Rest day · Next workout ' + state.restUntil
            : state.context === 'Scheduled for today'
              ? 'Today’s workout'
              : 'Up next'}
        </Text>
        {children || (
          <>
            <Text style={title}>{state.name}</Text>
            <Text style={muted}>{state.detail}</Text>
          </>
        )}
        <Button
          title={state.restUntil ? 'Start Workout Early' : 'Start Workout'}
          onPress={state.onPress}
          fullWidth
          style={action}
        />
      </View>
    );
  if (state.kind === 'resume')
    return (
      <View style={{ gap: 10 }}>
        <Text style={[T.footnote, { color: c.tint, fontWeight: '600' }]}>Workout in progress</Text>
        <View style={styles.row}>
          <Text accessibilityRole="header" style={title}>
            {state.name}
          </Text>
          {state.startedAt && <Elapsed start={state.startedAt} />}
        </View>
        <Text style={muted}>{state.detail}</Text>
        {state.completion != null && (
          <View
            accessible
            accessibilityRole="progressbar"
            accessibilityLabel="Sets logged"
            accessibilityValue={{ min: 0, max: 100, now: Math.round(state.completion * 100) }}
            style={{ height: 7, borderRadius: 4, backgroundColor: c.fillSecondary }}
          >
            <View
              style={{
                width: (state.completion * 100 + '%') as `${number}%`,
                height: 7,
                borderRadius: 4,
                backgroundColor: c.tint,
              }}
            />
          </View>
        )}
        {!!state.current && (
          <Text style={[T.subhead, { color: c.textSecondary }]}>
            Next set · <Text style={T.headline}>{state.current}</Text>
          </Text>
        )}
        <Button title="Resume Workout" onPress={state.onPress} fullWidth style={action} />
      </View>
    );
  if (state.kind === 'done')
    return (
      <View style={{ gap: 10 }}>
        <Text style={[T.headline, { color: c.successText }]}>Today’s workout is logged</Text>
        {!!state.name && (
          <View style={styles.row}>
            <Text style={title}>{state.name}</Text>
            {state.minutes != null && <Text style={muted}>{state.minutes} min</Text>}
          </View>
        )}
        <Text style={muted}>{state.next?.next ?? 'Your next workout will show here on its day.'}</Text>
        {!!state.next?.rest && <Text style={muted}>{state.next.rest}</Text>}
        {children}
      </View>
    );
  return (
    <View style={{ gap: 8 }}>
      <Text style={T.title1}>Set up your training</Text>
      <Text style={muted}>Create a split to see your workouts here.</Text>
      <Button title="Create Split" onPress={state.onPress} fullWidth style={action} />
    </View>
  );
}
const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
});
export default TodayCard;
