import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View, LayoutChangeEvent, type AccessibilityActionEvent } from 'react-native';
import Svg, { Defs, LinearGradient, Stop, Circle, Line, Path } from 'react-native-svg';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { Text, useColors } from '@/components/Themed';
import { Typography } from '@/constants/Typography';
import { Spacing } from '@/constants/Spacing';

export type SelectSource = 'touch' | 'accessibility';

export type ChartPoint = { value: number; label: string; highlight?: boolean };

interface LineChartProps {
  /** Oldest first, evenly spaced (one point per session). */
  points: readonly ChartPoint[];
  formatValue: (n: number) => string;
  /** VoiceOver reads this instead of the drawing. */
  accessibilityLabel: string;
  height?: number;
  accent?: string;
  /** The session picked by touch (shown with a guide line and a larger dot). */
  selectedIndex?: number;
  /** Makes the chart scrubbable: called with the nearest point when it changes, and how it was picked. */
  onSelect?: (index: number, source: SelectSource) => void;
  /** What VoiceOver reads for the selected point (with onSelect). */
  selectedDescription?: string;
}

const PAD_Y = 10;
const DOT = 4;

/** The point nearest a touch at `touchX` on a plot `width` wide (same spacing as the drawing). */
export function nearestIndex(touchX: number, width: number, count: number): number {
  if (count <= 1 || width <= DOT * 2) return 0;
  const i = Math.round(((touchX - DOT) * (count - 1)) / (width - DOT * 2));
  return Math.min(count - 1, Math.max(0, i));
}

/** Nice round bounds so the three axis labels read cleanly. */
export function chartRange(values: readonly number[]): { min: number; max: number } {
  if (values.length === 0) return { min: 0, max: 1 };
  let min = Math.min(...values);
  let max = Math.max(...values);
  if (min === max) {
    min -= 5;
    max += 5;
  }
  const span = max - min;
  const step = span > 50 ? 10 : span > 20 ? 5 : 2.5;
  return { min: Math.max(0, Math.floor((min - span * 0.1) / step) * step), max: Math.ceil((max + span * 0.1) / step) * step };
}

/**
 * A small line chart: a neutral ink line, dots on PR sessions only (in the effort colour), three
 * y labels and
 * the first and last x labels. Flat (no fill, no shadow), per DESIGN.md. With `onSelect`, a touch
 * or horizontal drag picks the nearest point (vertical swipes still scroll the page).
 */
export function LineChart({
  points,
  formatValue,
  accessibilityLabel,
  height = 180,
  accent,
  selectedIndex,
  onSelect,
  selectedDescription,
}: LineChartProps) {
  const colors = useColors();
  const [width, setWidth] = useState(0);
  const onLayout = (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width);

  const { min, max } = useMemo(() => chartRange(points.map(p => p.value)), [points]);
  const plotH = height - PAD_Y * 2;
  const x = (i: number) => (points.length <= 1 ? width / 2 : DOT + (i * (width - DOT * 2)) / (points.length - 1));
  const y = (v: number) => PAD_Y + plotH - ((v - min) / (max - min)) * plotH;
  const mid = (min + max) / 2;

  // The line, grid and dots only change with the data, not with the selection: a drag over
  // hundreds of sessions redraws just the guide line and the selected dot
  const staticLayer = useMemo(
    () => {
      if (width <= 0) return null;
      const path = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join(' ');
      return (
        <>
          {[max, mid, min].map(v => (
            <Line key={v} x1={0} x2={width} y1={y(v)} y2={y(v)} stroke={colors.separator} strokeWidth={StyleSheet.hairlineWidth} />
          ))}
          {accent && points.length > 1 && (
            <>
              <Defs>
                <LinearGradient id="strengthFill" x1="0%" y1="0%" x2="0%" y2="100%">
                  <Stop offset="0%" stopColor={accent} stopOpacity={0.17} />
                  <Stop offset="100%" stopColor={accent} stopOpacity={0} />
                </LinearGradient>
              </Defs>
              <Path d={path + ' L' + (width-DOT) + ',' + height + ' L' + DOT + ',' + height + ' Z'} fill="url(#strengthFill)" />
            </>
          )}
          {points.length > 1 ? (
            <Path d={path} stroke={accent ?? colors.textSecondary} strokeWidth={2} fill="none" strokeLinejoin="round" strokeLinecap="round" />
          ) : null}
          {/* Only personal records get a dot: the line alone shows the trend */}
          {points.map((p, i) =>
            p.highlight ? (
              <Circle key={i} cx={x(i)} cy={y(p.value)} r={DOT + 1} fill={colors.prBadge} stroke={colors.card} strokeWidth={1.5} />
            ) : null
          )}
        </>
      );
    },
    // x and y are derived from these
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [points, width, height, min, max, colors, accent]
  );

  const scrubbable = onSelect !== undefined && points.length > 1;
  // Refs keep the gesture (built once) reading the latest data. lastSent is the point last
  // reported, so a drag within one point's band, or a tap on the point shown, is silent.
  const lastSent = useRef<number | undefined>(selectedIndex);
  const latest = useRef({ width, count: points.length, onSelect });
  useLayoutEffect(() => {
    lastSent.current = selectedIndex;
    latest.current = { width, count: points.length, onSelect };
  });
  const report = (i: number, source: SelectSource) => {
    if (i === lastSent.current) return;
    lastSent.current = i;
    latest.current.onSelect?.(i, source);
  };
  const reportRef = useRef(report);
  useLayoutEffect(() => {
    reportRef.current = report;
  });
  const gesture = useMemo(() => {
    const at = (touchX: number) =>
      reportRef.current(nearestIndex(touchX, latest.current.width, latest.current.count), 'touch');
    return Gesture.Race(
      Gesture.Pan()
        .runOnJS(true)
        .enabled(scrubbable)
        .activeOffsetX([-6, 6])
        .failOffsetY([-12, 12])
        .onStart(e => at(e.x))
        .onUpdate(e => at(e.x)),
      // A scroll that starts on the chart must not end as a tap; a press-and-hold still selects
      Gesture.Tap()
        .runOnJS(true)
        .enabled(scrubbable)
        .maxDistance(10)
        .maxDuration(1500)
        .onEnd(e => at(e.x))
    );
  }, [scrubbable]);

  // VoiceOver steps from the last reported point, so two quick swipes move two sessions
  const step = (delta: number) => {
    if (!scrubbable) return;
    const from = lastSent.current ?? points.length - 1;
    const to = Math.min(points.length - 1, Math.max(0, from + delta));
    report(to, 'accessibility');
  };
  const onAccessibilityAction = (e: AccessibilityActionEvent) => {
    if (e.nativeEvent.actionName === 'increment') step(1);
    else if (e.nativeEvent.actionName === 'decrement') step(-1);
  };
  const sel = scrubbable && selectedIndex !== undefined ? points[selectedIndex] : undefined;

  return (
    <View
      accessible
      accessibilityRole={scrubbable ? 'adjustable' : 'image'}
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={scrubbable && selectedDescription ? { text: selectedDescription } : undefined}
      accessibilityActions={scrubbable ? [{ name: 'increment' }, { name: 'decrement' }] : undefined}
      onAccessibilityAction={scrubbable ? onAccessibilityAction : undefined}
    >
      <View style={styles.row}>
        <View style={[styles.yAxis, { height }]} importantForAccessibility="no-hide-descendants">
          {[max, mid, min].map(v => (
            <Text key={v} numberOfLines={1} adjustsFontSizeToFit style={[styles.axisText, { color: colors.textSecondary }]}>
              {formatValue(v)}
            </Text>
          ))}
        </View>
        <GestureDetector gesture={gesture}>
          <View style={styles.plot} onLayout={onLayout} testID="line-chart-plot">
            {width > 0 ? (
              <Svg width={width} height={height}>
                {sel && selectedIndex !== undefined ? (
                  <Line x1={x(selectedIndex)} x2={x(selectedIndex)} y1={0} y2={height} stroke={colors.textTertiary} strokeWidth={1} />
                ) : null}
                {staticLayer}
                {sel && selectedIndex !== undefined ? (
                  <Circle
                    cx={x(selectedIndex)}
                    cy={y(sel.value)}
                    r={DOT + 2.5}
                    fill={sel.highlight ? colors.prBadge : accent ?? colors.text}
                    stroke={colors.card}
                    strokeWidth={2}
                  />
                ) : null}
              </Svg>
            ) : (
              <View style={{ height }} />
            )}
          </View>
        </GestureDetector>
      </View>
      {points.length > 0 ? (
        <View style={styles.xAxis} importantForAccessibility="no-hide-descendants">
          <Text style={[styles.axisText, { color: colors.textSecondary }]}>{points[0].label}</Text>
          {points.length > 1 ? (
            <Text style={[styles.axisText, { color: colors.textSecondary }]}>{points[points.length - 1].label}</Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
  },
  yAxis: {
    width: 60,
    justifyContent: 'space-between',
    paddingVertical: PAD_Y - 7,
    paddingRight: Spacing.sm,
    alignItems: 'flex-end',
  },
  plot: {
    flex: 1,
  },
  xAxis: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginLeft: 44,
    marginTop: Spacing.xs,
  },
  axisText: {
    ...Typography.caption2,
    fontVariant: ['tabular-nums'],
  },
});

export default LineChart;
