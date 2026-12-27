import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text, useColors } from '@/components/Themed';
import { Button } from '@/components/ui';
import { Typography } from '@/constants/Typography';
import { Spacing, Radius, Layout } from '@/constants/Spacing';
import { haptics } from '@/utils/haptics';
import type { NextWorkoutNote } from '@/utils/nextWorkout';
import type { NextUpRow } from '@/utils/nextUpProgress';
import { NextUpRows } from './NextUpRows';

export type TodayState =
  | { kind: 'resume'; completion?: number; name: string; detail: string; onPress: () => void }
  | { kind: 'start'; name: string; context?: string; restUntil?: string; detail: string; onPress: () => void }
  | { kind: 'done'; next: NextWorkoutNote | null }
  | { kind: 'setup'; onPress: () => void };

/** How each lift in the session the card is about is moving: what to push before you start. */
export interface TodayLifts {
  rows: readonly NextUpRow[];
  onSeeInsights: () => void;
}

/** Keep the primary action above recommendations so late data never moves it. */
export function TodayCard({ state, lifts }: { state: TodayState; lifts?: TodayLifts | null }) {
  const colors = useColors();
  const hasLifts = !!lifts && lifts.rows.length > 0 && state.kind !== 'setup';

  const liftsSection = hasLifts ? (
    <View style={styles.lifts} testID="today-lifts">
      <View style={[styles.divider, { backgroundColor: colors.separator }]} />
      <View style={styles.liftsHeader}>
        <Text
          maxFontSizeMultiplier={Layout.maxLabelFontScale}
          style={[styles.liftsLabel, { color: colors.textSecondary }]}
          accessibilityRole="header"
        >
          Lifts to push
        </Text>
        <Pressable
          onPress={() => {
            haptics.tap();
            lifts.onSeeInsights();
          }}
          style={({ pressed }) => [styles.link, pressed && { backgroundColor: colors.fillPrimary }]}
          accessibilityRole="button"
          accessibilityLabel="See Insights"
        >
          <Text maxFontSizeMultiplier={Layout.maxLabelFontScale} style={[styles.linkText, { color: colors.tint }]}>
            See Insights
          </Text>
        </Pressable>
      </View>
      <NextUpRows rows={lifts.rows} />
    </View>
  ) : null;

  const shell = (children: React.ReactNode) => (
    <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.separator }]}>{children}</View>
  );

  switch (state.kind) {
    case 'resume':
    case 'start':
      return shell(
        <>
          {state.kind === 'start' && state.context && (
            <Text style={[styles.context, { color: state.restUntil ? colors.successText : colors.textSecondary }]}>
              {state.restUntil ? `Rest day · Next workout ${state.restUntil}` : state.context}
            </Text>
          )}
          <Text style={[Typography.title1, { color: colors.text }]} accessibilityRole="header">
            {state.name}
          </Text>
          <Text style={[styles.detail, { color: colors.textSecondary }]}>{state.detail}</Text>
          {state.kind==='resume' && state.completion!=null && (
            <View accessibilityRole="progressbar" accessibilityLabel="Sets logged"
              accessibilityValue={{min:0,max:100,now:Math.round(state.completion*100)}}
              style={{height:7,marginTop:8,borderRadius:4,backgroundColor:colors.fillSecondary}}>
              <View style={{width:`${100*state.completion}%`,height:7,borderRadius:4,backgroundColor:colors.tint}} />
            </View>
          )}
          <Button
            title={state.kind === 'resume' ? 'Resume Workout' : state.restUntil ? 'Start Workout Early' : 'Start Workout'}
            onPress={state.onPress}
            variant="primary"
            fullWidth
            style={styles.button}
          />
          {liftsSection}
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
          {liftsSection}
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
    // Lift rows run edge to edge, so their pressed fill keeps the card's corners
    overflow: 'hidden',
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
    marginTop: Spacing.md,
  },
  // The last lift row already has its own bottom padding
  context: { ...Typography.footnote, fontWeight: '600', marginBottom: Spacing.xs },
  // With no button under them, the rows run to the card's bottom edge too
  liftsLast: { marginBottom: -Spacing.lg },
  // Bleeds to the card's edges, like a grouped list inside it
  lifts: { marginHorizontal: -Spacing.lg, marginTop: Spacing.md },
  divider: { height: StyleSheet.hairlineWidth },
  liftsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    paddingLeft: Spacing.lg,
    paddingRight: Spacing.xs,
  },
  liftsLabel: { ...Typography.footnote, fontWeight: '600' },
  link: {
    minHeight: 44,
    paddingHorizontal: Spacing.md,
    justifyContent: 'center',
    borderRadius: Radius.medium,
  },
  linkText: { ...Typography.subhead, fontWeight: '600' },
});

export default TodayCard;
