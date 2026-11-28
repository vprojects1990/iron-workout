import React, { useState } from 'react';
import { StyleSheet, View, LayoutChangeEvent } from 'react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';
import { Text, useColors } from '@/components/Themed';
import { Typography } from '@/constants/Typography';
import { Spacing } from '@/constants/Spacing';

export type ChartPoint = { value: number; label: string; highlight?: boolean };

interface LineChartProps {
  /** Oldest first, evenly spaced (one point per session). */
  points: readonly ChartPoint[];
  formatValue: (n: number) => string;
  /** VoiceOver reads this instead of the drawing. */
  accessibilityLabel: string;
  height?: number;
}

const PAD_Y = 10;
const DOT = 4;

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
 * A small line chart: a neutral ink line (colour means state, and the line isn't tappable),
 * PR points in the effort colour, three y labels and the first
 * and last x labels. Flat (no fill, no shadow), per DESIGN.md.
 */
export function LineChart({ points, formatValue, accessibilityLabel, height = 180 }: LineChartProps) {
  const colors = useColors();
  const [width, setWidth] = useState(0);
  const onLayout = (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width);

  const { min, max } = chartRange(points.map(p => p.value));
  const plotH = height - PAD_Y * 2;
  const x = (i: number) => (points.length <= 1 ? width / 2 : DOT + (i * (width - DOT * 2)) / (points.length - 1));
  const y = (v: number) => PAD_Y + plotH - ((v - min) / (max - min)) * plotH;
  const path = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join(' ');
  const mid = (min + max) / 2;

  return (
    <View accessible accessibilityRole="image" accessibilityLabel={accessibilityLabel}>
      <View style={styles.row}>
        <View style={[styles.yAxis, { height }]} importantForAccessibility="no-hide-descendants">
          {[max, mid, min].map(v => (
            <Text key={v} style={[styles.axisText, { color: colors.textSecondary }]}>
              {formatValue(v)}
            </Text>
          ))}
        </View>
        <View style={styles.plot} onLayout={onLayout}>
          {width > 0 ? (
            <Svg width={width} height={height}>
              {[max, mid, min].map(v => (
                <Line
                  key={v}
                  x1={0}
                  x2={width}
                  y1={y(v)}
                  y2={y(v)}
                  stroke={colors.separator}
                  strokeWidth={StyleSheet.hairlineWidth}
                />
              ))}
              {points.length > 1 ? (
                <Path d={path} stroke={colors.textSecondary} strokeWidth={2} fill="none" strokeLinejoin="round" strokeLinecap="round" />
              ) : null}
              {points.map((p, i) =>
                p.highlight || i === points.length - 1 ? (
                  <Circle
                    key={i}
                    cx={x(i)}
                    cy={y(p.value)}
                    r={p.highlight ? DOT + 1 : DOT}
                    fill={p.highlight ? colors.prBadge : colors.text}
                    stroke={colors.card}
                    strokeWidth={1.5}
                  />
                ) : null
              )}
            </Svg>
          ) : (
            <View style={{ height }} />
          )}
        </View>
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
    width: 44,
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
