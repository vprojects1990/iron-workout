import { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Animated, { useSharedValue, useAnimatedStyle, withTiming, useReducedMotion } from 'react-native-reanimated';
import Storage from 'expo-sqlite/kv-store';
import { Text, useColors } from '@/components/Themed';
import { Typography } from '@/constants/Typography';
import { haptics } from '@/utils/haptics';

export const sections = ['Overview', 'Strength', 'Muscles'] as const;
export type Section = (typeof sections)[number];

export function usePreference<T extends string>(key: string, allowed: readonly T[], fallback: T) {
  const storageKey = 'insights.dashboard.' + key;
  const [value, setValue] = useState<T>(() => {
    try {
      const saved = Storage.getItemSync(storageKey) as T;
      if (allowed.includes(saved)) return saved;
    } catch {}
    return fallback;
  });
  const change = useCallback(
    (next: T) => {
      setValue(next);
      try {
        Storage.setItemSync(storageKey, next);
      } catch {
        /* Continue with the session preference. */
      }
    },
    [storageKey],
  );
  return [value, change] as const;
}

export function DashboardTabs({ value, choose }: { value: Section; choose: (section: Section) => void }) {
  const c = useColors();
  const reduce = useReducedMotion();
  const [width, setWidth] = useState(0);
  const progress = useSharedValue(sections.indexOf(value));
  useEffect(() => {
    const i = sections.indexOf(value);
    progress.value = reduce ? i : withTiming(i, { duration: 180 });
  }, [value, reduce, progress]);
  const motion = useAnimatedStyle(() => ({ transform: [{ translateX: progress.value * width }] }));
  return (
    <View
      accessibilityRole="tabbar"
      onLayout={(e) => setWidth((e.nativeEvent.layout.width - 4) / 3)}
      style={{ backgroundColor: c.fillSecondary, borderRadius: 13, padding: 2, flexDirection: 'row' }}
    >
      <Animated.View
        pointerEvents="none"
        style={[
          { position: 'absolute', left: 2, top: 2, bottom: 2, width, backgroundColor: c.card, borderRadius: 11 },
          motion,
        ]}
      />
      {sections.map((section) => (
        <Pressable
          key={section}
          accessibilityRole="button"
          accessibilityState={{ selected: value === section }}
          onPress={() => {
            if (section !== value) {
              haptics.selection();
              choose(section);
            }
          }}
          style={{ flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center' }}
        >
          <Text
            style={[
              Typography.subhead,
              {
                fontSize: 14,
                fontWeight: '600',
                textAlign: 'center',
                color: section === value ? c.tint : c.textSecondary,
              },
            ]}
          >
            {section}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}
const help = {
  Overview:
    'Weekly bars count completed workouts. The plan line uses scheduled training days. Changes compare equal calendar periods. Averages use working sets and exclude timed sessions over three hours from duration. Rest is planned rest.',
  Strength:
    'The chart follows the selected lift and period. Green markers show new highs against earlier sessions. Recommendations use the latest sessions. Lift progress compares matching workout days. Three sessions at one weight without improvement count as a stall.',
  Muscles:
    'Darker red means more primary working sets relative to the most trained muscle. Assisting sets are counted separately. Warm-ups are excluded. Recovery is your own rating, which resets the next day or after training that muscle again.',
};
export function DashboardHelp({ section }: { section: Section }) {
  const c = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={'About ' + section}
      onPress={() => Alert.alert(section, help[section])}
      style={{ width: 44, height: 44, alignItems: 'flex-end', justifyContent: 'center' }}
    >
      <Ionicons name="information-circle-outline" size={24} color={c.tint} />
    </Pressable>
  );
}
