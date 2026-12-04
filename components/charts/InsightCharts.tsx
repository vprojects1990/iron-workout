import React, { useState } from 'react';
import { PixelRatio, Pressable, StyleSheet, View as RNView, type LayoutChangeEvent } from 'react-native';
import { BarChart } from 'react-native-gifted-charts';
import { Text, useColors } from '@/components/Themed';
import { Typography, TextStyles, FontFamilies } from '@/constants/Typography';
import { Spacing, Radius, Layout } from '@/constants/Spacing';

/**
 * Insights chart building blocks, matching the Stitch mock "Insights (Refined)". The only place
 * that uses react-native-gifted-charts, so the library can be swapped or mocked in one spot.
 * Bars are the fixed coral fill (`buttonPrimary`): time, sets, rest and weekly workouts are effort
 * measures under DESIGN.md's Signal Rule, and white numbers on it pass contrast in both modes.
 * Progression keeps mint (progressing) and amber (stalled).
 */

const CHART_HEIGHT = 132;
/** A bar shorter than this shows its value above it instead of inside. */
const INSIDE_LABEL_MIN = 24;
/** How far a top label moves down to sit inside the bar's top: its own height plus a small inset. */
const INSIDE_LABEL_SHIFT = 20;

/**
 * A chart card: an uppercase label, the headline number with a short caption on its baseline,
 * then the chart. The label is a heading for VoiceOver's rotor; the rest is one element that
 * reads `accessibilityLabel` instead of the bars.
 */
export function ChartCard({
  label,
  value,
  caption,
  footnote,
  hero = false,
  empty,
  accessibilityLabel,
  children,
}: {
  label: string;
  value?: string | null;
  caption?: string | null;
  footnote?: string | null;
  /** The first card on the screen: a larger number, as in the Stitch mock. */
  hero?: boolean;
  /** Shown (and read by VoiceOver) instead of the chart when there's nothing to chart. */
  empty?: string | null;
  accessibilityLabel: string;
  children: React.ReactNode;
}) {
  const colors = useColors();
  return (
    <RNView style={[styles.card, { backgroundColor: colors.card, borderColor: colors.separator }]}>
      <Text style={[styles.cardLabel, { color: colors.textTertiary }]} accessibilityRole="header">
        {label}
      </Text>
      <RNView accessible accessibilityLabel={empty ? `${label}: ${empty}` : accessibilityLabel}>
        {value || caption ? (
          <RNView style={styles.headline}>
            {value ? (
              <Text maxFontSizeMultiplier={Layout.maxNumericFontScale} style={[hero ? styles.heroValue : styles.headlineValue, { color: colors.text }]}>
                {value}
              </Text>
            ) : null}
            {caption ? (
              <Text style={[styles.headlineCaption, { color: colors.textTertiary }]} numberOfLines={2}>
                {caption}
              </Text>
            ) : null}
          </RNView>
        ) : null}
        {empty ? (
          <Text style={[styles.empty, { color: colors.textSecondary }]}>{empty}</Text>
        ) : (
          <RNView importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={styles.chartArea}>
            {children}
          </RNView>
        )}
      </RNView>
      {footnote ? <Text style={[styles.footnote, { color: colors.textSecondary }]}>{footnote}</Text> : null}
    </RNView>
  );
}

/** Measures the width the chart can use. */
function useWidth(): [number, (e: LayoutChangeEvent) => void] {
  const [width, setWidth] = useState(0);
  return [width, e => setWidth(Math.floor(e.nativeEvent.layout.width))];
}

/** A computed number (an average), so DM Sans Bold with tabular figures per DESIGN.md's Logged-Number Rule. */
function Value({ text, color }: { text: string; color: string }) {
  return (
    <Text maxFontSizeMultiplier={Layout.maxNumericFontScale} numberOfLines={1} style={[styles.value, { color }]}>
      {text}
    </Text>
  );
}

function XLabel({ text, width }: { text: string; width: number }) {
  const colors = useColors();
  return (
    <RNView style={[styles.xLabel, { width }]}>
      <Text maxFontSizeMultiplier={Layout.maxLabelFontScale} numberOfLines={1} style={[styles.xLabelText, { color: colors.textSecondary }]}>
        {text}
      </Text>
    </RNView>
  );
}

/**
 * True when the bars fit the width, so the chart needn't scroll (and is never clipped when it
 * can't). Each slot is a bar plus its gap, with half a gap before the first bar and half after
 * the last, so `count` slots fill exactly `count * slot`.
 */
function fitsWidth(count: number, slot: number, width: number): boolean {
  return count * slot <= width + 1;
}

/** Roughly how wide a value label is at the current text size (12pt bold, capped like the label). */
function labelWidth(text: string): number {
  return text.length * 7.4 * Math.min(PixelRatio.getFontScale(), Layout.maxNumericFontScale);
}

/** Settings every chart shares: no y axis, a hairline baseline, two faint rules, no animation. */
function useBaseProps() {
  const colors = useColors();
  return {
    noOfSections: 3,
    rulesType: 'solid' as const,
    rulesColor: colors.fillSecondary,
    rulesThickness: 1,
    hideYAxisText: true,
    yAxisThickness: 0,
    yAxisLabelWidth: 0,
    xAxisThickness: StyleSheet.hairlineWidth,
    xAxisColor: colors.separator,
    xAxisLabelsHeight: 20,
    disablePress: true,
    isAnimated: false,
  };
}

/** A dashed reference line with no label: the number it marks is in the card's headline. */
function useReferenceLine(position: number | null | undefined) {
  const colors = useColors();
  if (position === null || position === undefined) return {};
  return {
    showReferenceLine1: true,
    referenceLine1Position: position,
    // type: gifted otherwise copies rulesType (solid). zIndex -1: behind the bars, so it never crosses a value
    referenceLine1Config: { type: 'dashed' as const, color: colors.textTertiary, dashWidth: 4, dashGap: 4, thickness: 1, zIndex: -1 },
  };
}

/** Says what the dashed line marks, under the chart: "- - - Average 58m". */
function ReferenceKey({ text }: { text: string }) {
  const colors = useColors();
  return (
    <RNView style={styles.refKey}>
      <RNView style={styles.refDashes}>
        {[0, 1, 2].map(i => (
          <RNView key={i} style={[styles.refDash, { backgroundColor: colors.textSecondary }]} />
        ))}
      </RNView>
      <Text maxFontSizeMultiplier={Layout.maxLabelFontScale} style={[styles.refKeyText, { color: colors.textSecondary }]}>
        {text}
      </Text>
    </RNView>
  );
}

export type Bar = {
  label: string;
  value: number;
  /** Shown inside the top of the bar, e.g. "53m". */
  valueLabel: string;
};

/** One bar per workout day, the value inside each bar, an optional dashed average line. */
export function DayBarChart({
  bars,
  average,
  averageLabel,
}: {
  bars: readonly Bar[];
  average?: number | null;
  /** What the dashed line marks, e.g. "Average 58m". */
  averageLabel?: string;
}) {
  const colors = useColors();
  const base = useBaseProps();
  const refLine = useReferenceLine(average);
  const [width, onLayout] = useWidth();
  const max = Math.max(...bars.map(b => b.value), average ?? 0, 1) * 1.2;
  // Past ~8 workout days the slots stop shrinking and it scrolls
  const visible = Math.min(Math.max(bars.length, 1), 8);
  const slot = width / visible;
  const barWidth = Math.min(44, Math.max(28, slot * 0.55));
  const spacing = Math.max(8, slot - barWidth);

  return (
    <RNView onLayout={onLayout} testID="bar-chart">
      {width > 0 && (
        <BarChart
          {...base}
          {...refLine}
          data={bars.map(b => {
            // Inside only when the bar is tall and wide enough; otherwise above, in ink
            const inside = (b.value / max) * CHART_HEIGHT >= INSIDE_LABEL_MIN && labelWidth(b.valueLabel) <= barWidth - 4;
            return {
              value: b.value,
              frontColor: colors.buttonPrimary,
              // gifted 1.4.83 never renders barInnerComponent, so the top label is shifted down into the bar
              topLabelContainerStyle: {
                width: barWidth + spacing,
                marginLeft: -spacing / 2,
                ...(inside ? { transform: [{ translateY: INSIDE_LABEL_SHIFT }], zIndex: 2 } : null),
              },
              topLabelComponent: () => <Value text={b.valueLabel} color={inside ? colors.buttonPrimaryText : colors.text} />,
              labelComponent: () => <XLabel text={b.label} width={barWidth + spacing} />,
            };
          })}
          width={width}
          height={CHART_HEIGHT}
          barWidth={barWidth}
          spacing={spacing}
          initialSpacing={spacing / 2}
          endSpacing={0}
          maxValue={max}
          barBorderTopLeftRadius={6}
          barBorderTopRightRadius={6}
          disableScroll={fitsWidth(bars.length, barWidth + spacing, width)}
        />
      )}
      {average !== null && average !== undefined && averageLabel ? <ReferenceKey text={averageLabel} /> : null}
    </RNView>
  );
}

export type BarPair = { label: string; a: number; b: number };

/**
 * Two bars per workout day (sets in coral, exercises in ink), values above, a legend over the
 * chart. Scrolls past 6 workout days.
 */
export function PairedDayBarChart({ pairs, legend }: { pairs: readonly BarPair[]; legend: [string, string] }) {
  const colors = useColors();
  const base = useBaseProps();
  const [width, onLayout] = useWidth();
  const max = Math.max(...pairs.flatMap(p => [p.a, p.b]), 1) * 1.25;
  const visible = Math.min(Math.max(pairs.length, 1), 6);
  const slot = width / visible;
  const gap = 3;
  const barWidth = Math.min(28, Math.max(14, (slot * 0.6 - gap) / 2));
  const pairWidth = barWidth * 2 + gap;
  const between = Math.max(8, slot - pairWidth);
  const aColor = colors.buttonPrimary;
  const bColor = colors.textSecondary;
  const top = (text: string, color: string) => ({
    topLabelContainerStyle: { width: barWidth + 16, marginLeft: -8 },
    topLabelComponent: () => <Value text={text} color={color} />,
  });

  return (
    <RNView onLayout={onLayout} testID="bar-chart">
      <Legend items={[{ color: aColor, label: legend[0] }, { color: bColor, label: legend[1] }]} square style={styles.legendTop} />
      {width > 0 && (
        <BarChart
          {...base}
          data={pairs.flatMap(p => [
            {
              value: p.a,
              frontColor: aColor,
              spacing: gap,
              // One label under the pair: gifted sizes the first bar's label box to labelWidth + spacing
              labelWidth: pairWidth - gap,
              labelComponent: () => <XLabel text={p.label} width={pairWidth} />,
              ...top(String(p.a), colors.text),
            },
            { value: p.b, frontColor: bColor, ...top(String(p.b), colors.textSecondary) },
          ])}
          width={width}
          height={CHART_HEIGHT}
          barWidth={barWidth}
          spacing={between}
          initialSpacing={between / 2}
          endSpacing={0}
          maxValue={max}
          barBorderTopLeftRadius={4}
          barBorderTopRightRadius={4}
          disableScroll={fitsWidth(pairs.length, pairWidth + between, width)}
        />
      )}
    </RNView>
  );
}

export type WeekBar = { value: number; label?: string; alignEnd?: boolean };

/** Workouts per week, a dashed plan line. Scrolls when there are many weeks. */
export function WeeklyBarChart({ weeks, plan }: { weeks: readonly WeekBar[]; plan: number | null }) {
  const colors = useColors();
  const base = useBaseProps();
  const refLine = useReferenceLine(plan);
  const [width, onLayout] = useWidth();
  const max = Math.max(...weeks.map(w => w.value), plan ?? 0, 1) * 1.2;
  // Up to 12 weeks fit in the card (longer ranges scroll, ending at this week); a few weeks
  // don't stretch into fat bars
  const fit = Math.min(Math.max(weeks.length, 6), 12);
  const slot = width / fit;
  const barWidth = Math.max(8, Math.min(28, slot * 0.6));
  const spacing = Math.max(4, slot - barWidth);

  return (
    <RNView onLayout={onLayout} testID="bar-chart">
      {width > 0 && (
        <BarChart
          {...base}
          {...refLine}
          data={weeks.map(w => ({
            value: w.value,
            // Every week the same solid coral; the label says this week is still going ("This week so far")
            frontColor: colors.buttonPrimary,
            // Only labelled weeks get a label component: "All" can hold hundreds of weeks
            ...(w.label
              ? {
                  labelComponent: () => (
                    <Text
                      maxFontSizeMultiplier={Layout.maxLabelFontScale}
                      numberOfLines={1}
                      // The last label ("This week so far") ends at the last bar, so it isn't cut off
                      style={[styles.weekLabel, w.alignEnd ? styles.weekLabelEnd : null, { color: colors.textSecondary }]}
                    >
                      {w.label}
                    </Text>
                  ),
                }
              : {}),
          }))}
          width={width}
          height={CHART_HEIGHT - 20}
          barWidth={barWidth}
          spacing={spacing}
          initialSpacing={spacing / 2}
          endSpacing={0}
          maxValue={max}
          barBorderTopLeftRadius={4}
          barBorderTopRightRadius={4}
          scrollToEnd
          disableScroll={fitsWidth(weeks.length, barWidth + spacing, width)}
        />
      )}
      {plan !== null ? <ReferenceKey text={`Plan: ${plan} ${plan === 1 ? 'workout' : 'workouts'} a week`} /> : null}
    </RNView>
  );
}

export type ProgressCounts = { progressed: number; held: number; dropped: number };

/** "2 of 2 up", "1 up · 1 hold", "1 hold · 1 stalled", in the colour of its news. */
export function progressSummary({ progressed, held, dropped }: ProgressCounts): {
  text: string;
  tone: 'success' | 'warning' | 'neutral';
} {
  const total = progressed + held + dropped;
  if (total > 0 && progressed === total) return { text: `${progressed} of ${total} up`, tone: 'success' };
  const parts = [
    progressed > 0 ? `${progressed} up` : null,
    held > 0 ? `${held} hold` : null,
    dropped > 0 ? `${dropped} stalled` : null,
  ].filter(Boolean);
  return { text: parts.join(' · '), tone: dropped > 0 ? 'warning' : 'neutral' };
}

/** One body part: its name, a coloured summary, and a 100% stacked bar. Opens its lifts. */
export function ProgressRow({ label, onPress, ...counts }: ProgressCounts & { label: string; onPress: () => void }) {
  const colors = useColors();
  const { progressed, held, dropped } = counts;
  const summary = progressSummary(counts);
  const tone = summary.tone === 'success' ? colors.successText : summary.tone === 'warning' ? colors.warningText : colors.textTertiary;
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.progressRow, pressed && { backgroundColor: colors.fillPrimary }]}
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${progressed} progressing, ${held} holding, ${dropped} stalled`}
      accessibilityHint="Shows the lifts behind it"
    >
      <RNView style={styles.progressTop}>
        <Text style={[styles.progressLabel, { color: colors.text }]}>{label}</Text>
        <Text maxFontSizeMultiplier={Layout.maxLabelFontScale} style={[styles.progressCount, { color: tone }]}>
          {summary.text}
        </Text>
      </RNView>
      <RNView style={[styles.stack, { backgroundColor: colors.fillSecondary }]}>
        {progressed > 0 && <RNView style={{ flex: progressed, backgroundColor: colors.success }} />}
        {held > 0 && <RNView style={{ flex: held, backgroundColor: colors.textTertiary }} />}
        {dropped > 0 && <RNView style={{ flex: dropped, backgroundColor: colors.warning }} />}
      </RNView>
    </Pressable>
  );
}

function Legend({ items, square, style }: { items: { color: string; label: string }[]; square?: boolean; style?: object }) {
  const colors = useColors();
  return (
    <RNView style={[styles.legend, style]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {items.map(i => (
        <RNView key={i.label} style={styles.legendItem}>
          <RNView style={[styles.legendDot, square && styles.legendSquare, { backgroundColor: i.color }]} />
          <Text style={[styles.legendText, { color: colors.textSecondary }]}>{i.label}</Text>
        </RNView>
      ))}
    </RNView>
  );
}

/** The progression legend, at the top of the card above a hairline. */
export function ProgressLegend() {
  const colors = useColors();
  return (
    <RNView style={[styles.legendDivider, { borderBottomColor: colors.separator }]}>
      <Legend
        items={[
          { color: colors.success, label: 'Progressing' },
          { color: colors.textTertiary, label: 'Holding' },
          { color: colors.warning, label: 'Stalled' },
        ]}
      />
    </RNView>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: Radius.large,
    borderWidth: StyleSheet.hairlineWidth,
    padding: Spacing.lg,
    gap: Spacing.xs,
  },
  cardLabel: { ...TextStyles.statLabel },
  headline: { flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', columnGap: Spacing.sm },
  headlineValue: { ...TextStyles.statValue },
  heroValue: { ...TextStyles.statValue, fontSize: 34, lineHeight: 41 },
  headlineCaption: { ...Typography.footnote, fontVariant: ['tabular-nums'], flexShrink: 1 },
  chartArea: { marginTop: Spacing.md },
  footnote: { ...Typography.footnote, marginTop: Spacing.xs },
  empty: { ...Typography.footnote, marginTop: Spacing.md },
  value: { fontFamily: FontFamilies.display.bold, fontSize: 12, lineHeight: 14, fontVariant: ['tabular-nums'], textAlign: 'center' },
  xLabel: { alignItems: 'center' },
  xLabelText: { ...Typography.caption1 },
  weekLabel: { ...Typography.caption2, width: 120 },
  weekLabelEnd: { position: 'absolute', right: 0, textAlign: 'right' },
  progressRow: { paddingVertical: Spacing.sm, gap: Spacing.xs, borderRadius: Radius.medium },
  progressTop: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  progressLabel: { ...Typography.body, fontWeight: '600', flex: 1 },
  progressCount: { ...Typography.footnote, fontWeight: '500', fontVariant: ['tabular-nums'] },
  stack: { flexDirection: 'row', height: 8, borderRadius: 4, overflow: 'hidden', gap: 2 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', columnGap: Spacing.lg, rowGap: Spacing.xs },
  legendTop: { marginBottom: Spacing.md },
  refKey: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs, marginTop: Spacing.md },
  refDashes: { flexDirection: 'row', gap: 3 },
  refDash: { width: 4, height: 1.5 },
  refKeyText: { ...Typography.footnote },
  legendDivider: { paddingBottom: Spacing.sm, marginBottom: Spacing.xs, borderBottomWidth: StyleSheet.hairlineWidth },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs },
  legendDot: { width: 8, height: 8, borderRadius: 4 },
  legendSquare: { borderRadius: 2 },
  legendText: { ...Typography.footnote },
});
