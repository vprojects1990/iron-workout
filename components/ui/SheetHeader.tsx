import React from 'react';
import { StyleSheet, View, Pressable, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Text, useColors } from '@/components/Themed';
import { Typography, TextStyles } from '@/constants/Typography';
import { Spacing } from '@/constants/Spacing';

export interface SheetAction {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  /** Shows a spinner in place of the label. */
  busy?: boolean;
  /** Confirming actions (Save, Done, Create) are bold, like iOS. */
  emphasis?: boolean;
  accessibilityLabel?: string;
  testID?: string;
  /** Shows a back chevron before the label, for a view that behaves like an iOS push. */
  back?: boolean;
}

interface SheetHeaderProps {
  title: string;
  left?: SheetAction;
  right?: SheetAction;
}

/** iOS sheet header: centred title, plain text actions in the tint colour, 44 pt targets. */
export function SheetHeader({ title, left, right }: SheetHeaderProps) {
  const colors = useColors();

  const action = (a: SheetAction | undefined, align: 'left' | 'right') => (
    <View style={[styles.side, align === 'right' && styles.sideRight]}>
      {a && (
        <Pressable
          testID={a.testID}
          onPress={a.onPress}
          disabled={a.disabled || a.busy}
          hitSlop={8}
          style={({ pressed }) => [styles.action, pressed && { opacity: 0.5 }]}
          accessibilityRole="button"
          accessibilityLabel={a.accessibilityLabel ?? a.label}
          accessibilityState={{ disabled: !!(a.disabled || a.busy), busy: !!a.busy }}
        >
          {a.busy ? (
            <ActivityIndicator size="small" color={colors.textSecondary} />
          ) : (
            <View style={styles.labelRow}>
              {a.back ? (
                <Ionicons name="chevron-back" size={24} color={a.disabled ? colors.textTertiary : colors.tint} style={styles.chevron} />
              ) : null}
              <Text
                style={[
                  styles.actionText,
                  a.emphasis && styles.emphasis,
                  { color: a.disabled ? colors.textTertiary : colors.tint },
                ]}
              >
                {a.label}
              </Text>
            </View>
          )}
        </Pressable>
      )}
    </View>
  );

  return (
    <View style={[styles.header, { borderBottomColor: colors.separator }]}>
      {action(left, 'left')}
      <Text style={[styles.title, { color: colors.text }]} numberOfLines={1} accessibilityRole="header">
        {title}
      </Text>
      {action(right, 'right')}
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 56,
    paddingHorizontal: Spacing.sm,
    paddingTop: Spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  side: {
    width: 96,
    alignItems: 'flex-start',
  },
  sideRight: {
    alignItems: 'flex-end',
  },
  action: {
    minHeight: 44,
    minWidth: 44,
    justifyContent: 'center',
    paddingHorizontal: Spacing.sm,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  chevron: {
    marginLeft: -Spacing.xs,
    marginRight: -2,
  },
  actionText: {
    ...Typography.body,
  },
  emphasis: {
    ...TextStyles.button,
  },
  title: {
    ...Typography.headline,
    flex: 1,
    textAlign: 'center',
  },
});

export default SheetHeader;
