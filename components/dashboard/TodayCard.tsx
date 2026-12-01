import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Text, useColors } from '@/components/Themed';
import { Button } from '@/components/ui';
import { Typography } from '@/constants/Typography';
import { Spacing, Radius } from '@/constants/Spacing';
import type { NextWorkoutNote } from '@/utils/nextWorkout';

export type TodayState =
  | { kind: 'resume'; name: string; detail: string; onPress: () => void }
  | { kind: 'start'; name: string; detail: string; onPress: () => void }
  | { kind: 'done'; next: NextWorkoutNote | null }
  | { kind: 'setup'; onPress: () => void };

/** The one primary action on the Workout tab: resume, start today's workout, or set up. */
export function TodayCard({ state }: { state: TodayState }) {
  const colors = useColors();

  const shell = (children: React.ReactNode) => (
    <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.separator }]}>{children}</View>
  );

  switch (state.kind) {
    case 'resume':
    case 'start':
      return shell(
        <>
          <Text style={[styles.title, { color: colors.text }]} numberOfLines={2}>
            {state.name}
          </Text>
          <Text style={[styles.detail, { color: colors.textSecondary }]}>{state.detail}</Text>
          <Button
            title={state.kind === 'resume' ? 'Resume Workout' : 'Start Workout'}
            onPress={state.onPress}
            variant="primary"
            fullWidth
            style={styles.button}
          />
        </>
      );
    case 'done':
      return shell(
        <>
          <Text style={[styles.title, { color: colors.text }]}>Today’s workout is logged</Text>
          {state.next ? (
            <>
              <Text style={[styles.detail, { color: colors.text }]}>{state.next.next}</Text>
              {state.next.rest ? (
                <Text style={[styles.restLine, { color: colors.textSecondary }]}>{state.next.rest}</Text>
              ) : null}
            </>
          ) : (
            <Text style={[styles.detail, { color: colors.textSecondary }]}>
              Your next workout will show here on its day.
            </Text>
          )}
        </>
      );
    case 'setup':
      return shell(
        <>
          <Text style={[styles.title, { color: colors.text }]}>Set up your training</Text>
          <Text style={[styles.detail, { color: colors.textSecondary }]}>
            Create a split with your workout days and exercises, and today’s workout will appear here.
          </Text>
          <Button title="Create Split" onPress={state.onPress} variant="primary" fullWidth style={styles.button} />
        </>
      );
  }
}

const styles = StyleSheet.create({
  card: {
    borderRadius: Radius.large,
    borderWidth: StyleSheet.hairlineWidth,
    padding: Spacing.lg,
  },
  title: {
    ...Typography.title2,
  },
  detail: {
    ...Typography.subhead,
    marginTop: Spacing.xs,
  },
  restLine: {
    ...Typography.subhead,
    marginTop: Spacing.xxs,
  },
  button: {
    // Concentric corners: one radius step smaller than the card it sits in
    borderRadius: Radius.medium,
    marginTop: Spacing.lg,
  },
});

export default TodayCard;
