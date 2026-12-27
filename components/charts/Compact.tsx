import { View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { Text, useColors } from '@/components/Themed';
import { Typography } from '@/constants/Typography';

export function Spark({ values, width = 76 }: { values?: readonly number[]; width?: number }) {
  const c = useColors();
  if (!values || values.length < 2 || !values.some((v) => v > 0)) return null;
  const min = Math.min(...values),
    max = Math.max(...values);
  const y = (v: number) => (max === min ? 13 : 21 - (16 * (v - min)) / (max - min));
  const path = values
    .map((v, i) => (i ? 'L' : 'M') + (3 + ((width - 6) * i) / (values.length - 1)) + ',' + y(v))
    .join(' ');
  return (
    <View pointerEvents="none" accessible={false}>
      <Svg width={width} height={26}>
        <Path d={path} stroke={c.tint} strokeWidth={2} fill="none" strokeLinejoin="round" strokeLinecap="round" />
        <Circle cx={width - 3} cy={y(values[values.length - 1]!)} r={3} fill={c.tint} />
      </Svg>
    </View>
  );
}

export function Pair({ previous, current, label }: { previous: number; current: number; label?: string }) {
  const c = useColors();
  const peak = Math.max(previous, current);
  if (!(peak > 0)) return null;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      {label && <Text style={[Typography.footnote, { color: c.textSecondary, width: 54 }]}>{label}</Text>}
      <View style={{ flex: 1, gap: 4 }}>
        {[previous, current].map((v, i) => (
          <View key={i} style={{ height: 6, borderRadius: 4, backgroundColor: c.fillTertiary }}>
            <View
              style={{
                height: 6,
                width: `${(100 * v) / peak}%`,
                borderRadius: 4,
                backgroundColor: i ? c.tint : c.textSecondary,
              }}
            />
          </View>
        ))}
      </View>
    </View>
  );
}
