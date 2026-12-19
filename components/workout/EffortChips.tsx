import React from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Text, useColors } from '@/components/Themed';
import { Typography } from '@/constants/Typography';
import { Spacing, Radius, Layout } from '@/constants/Spacing';
import { EFFORT_OPTIONS } from '@/constants/Training';
import { haptics } from '@/utils/haptics';

interface EffortChipsProps {
  /** Reps in reserve, or null when not rated. */
  value: number | null;
  /** Called with the new rating; tapping the chosen one again clears it (null). */
  onChange: (rir: number | null) => void;
  /** "set 2", for VoiceOver. */
  setLabel: string;
}

/** Compact 32 pt chips keep a 44 pt touch target. */
const CHIP_HIT_SLOP = { top: 6, bottom: 6 };

/** "How hard?" with Easy · 2 left · 1 left · Max. One tap, optional. */
export function EffortChips({ value, onChange, setLabel }: EffortChipsProps) {
  const colors = useColors();
  const { width, fontScale } = useWindowDimensions();
  const stacked = width < 375 || fontScale > 1.15;
  return (
    <View style={stacked ? styles.stacked : styles.row} accessibilityRole="radiogroup" accessibilityLabel={`How hard was ${setLabel}?`}>
      <Text maxFontSizeMultiplier={Layout.maxNumericFontScale} style={[styles.prompt, { color: colors.textSecondary }]} importantForAccessibility="no" accessibilityElementsHidden>
        How hard?
      </Text>
      <View style={[styles.chips, !stacked && { flex: 1 }]}>
        {EFFORT_OPTIONS.map(o => {
          const selected = value === o.rir;
          return (
            <Pressable
              key={o.rir}
              onPress={() => {
                haptics.selection();
                onChange(selected ? null : o.rir);
              }}
              hitSlop={CHIP_HIT_SLOP}
              style={({ pressed }) => [
                styles.chip,
                { backgroundColor: selected ? colors.buttonPrimary : pressed ? colors.fillPrimary : colors.card },
              ]}
              accessibilityRole="radio"
              accessibilityState={{ selected, checked: selected }}
              accessibilityLabel={o.spoken}
              accessibilityHint={selected ? 'Double tap to clear' : undefined}
              testID={`effort-${o.rir}`}
            >
              <Text
                maxFontSizeMultiplier={Layout.maxNumericFontScale}
                style={[styles.chipText, { color: selected ? colors.buttonPrimaryText : colors.text }]}
                numberOfLines={1}
              >
                {o.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  stacked: { gap: Spacing.sm },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  prompt: {
    ...Typography.footnote,
  },
  // 6 pt: room between chips without cutting "2 left" at large text on a 375 pt screen
  chips: {
    flexDirection: 'row',
    gap: Spacing.sm - 2,
  },
  chip: {
    flex: 1,
    minHeight: 32,
    borderRadius: Radius.small,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.xs,
  },
  chipText: {
    ...Typography.footnote,
    fontWeight: '600',
  },
});

export default EffortChips;
