import React from 'react';
import { View, Pressable, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Text, useColors } from '@/components/Themed';
import { Typography as T } from '@/constants/Typography';
import { FULL_DAYS } from '@/constants/Labels';

export function WeekStrip({
  workoutCount,
  plannedDays,
  workoutDays,
  onDay,
}: {
  workoutCount: number;
  plannedDays: number[];
  workoutDays: number[];
  onDay?: (index: number) => void;
}) {
  const c = useColors();
  const today = (new Date().getDay() + 6) % 7;
  return (
    <View style={{ gap: 16 }}>
      <View style={styles.row}>
        <Text style={T.title3} accessibilityRole="header">
          This week
        </Text>
        <Text style={[T.subhead, { color: c.textSecondary }]}>
          {plannedDays.length
            ? workoutCount + ' of ' + plannedDays.length
            : workoutCount + ' workout' + (workoutCount === 1 ? '' : 's')}
        </Text>
      </View>
      <View style={styles.row}>
        {FULL_DAYS.map((name, i) => {
          const done = workoutDays.includes(i),
            planned = plannedDays.includes(i),
            now = today === i;
          return (
            <Pressable
              key={name}
              disabled={!planned || !onDay}
              accessibilityRole={planned ? 'button' : 'text'}
              accessibilityLabel={
                name + (now ? ', today' : '') + (done ? ', completed' : planned ? ', planned' : ', rest')
              }
              accessibilityHint={planned ? 'Preview workout' : undefined}
              onPress={() => onDay?.(i)}
              style={({ pressed }) => ({ flex: 1, alignItems: 'center', gap: 9, opacity: pressed ? 0.5 : 1 })}
            >
              <Text
                maxFontSizeMultiplier={1.3}
                style={[T.footnote, { color: now ? c.tint : c.textSecondary, fontWeight: now ? '700' : '500' }]}
              >
                {name.slice(0, 3)}
              </Text>
              <View
                style={[
                  styles.circle,
                  {
                    backgroundColor: done ? c.success : now && planned ? c.tint : 'transparent',
                    borderColor: now ? c.tint : c.textTertiary,
                    borderWidth: now ? 2 : planned && !done ? 1.5 : 0,
                  },
                ]}
              >
                {done ? (
                  <Ionicons name="checkmark" size={18} color={c.textOnLightFill} />
                ) : !planned ? (
                  <View
                    style={{
                      height: 6,
                      width: 6,
                      borderRadius: 3,
                      backgroundColor: now ? c.tint : c.separatorOpaque,
                    }}
                  />
                ) : null}
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  circle: { width: 26, height: 26, borderRadius: 13, justifyContent: 'center', alignItems: 'center' },
});
export default WeekStrip;
