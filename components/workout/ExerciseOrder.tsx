import React, { useState } from 'react';
import { Modal, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Text, useColors } from '@/components/Themed';
import { SheetHeader } from '@/components/ui/SheetHeader';
import { Spacing, Radius } from '@/constants/Spacing';
import { Typography } from '@/constants/Typography';
import { moveRow } from '@/utils/workoutFlow';

type Card = { id: string; name: string };


function Handle({ name, move, preview, height }: {
  height: number;
  name: string;
  move: (offset: number) => void;
  preview: (offset: number | null) => void;
}) {
  const colors = useColors();
  // Keep the responder stable while a drag updates the preview.
  const actions = React.useRef({ move, preview });
  actions.current = { move, preview };
  const pan = React.useMemo(() => Gesture.Pan().runOnJS(true).minDistance(2)
    .onStart(() => actions.current.preview(0))
    .onUpdate(event => actions.current.preview(Math.round(event.translationY / height)))
    .onEnd(event => actions.current.move(Math.round(event.translationY / height)))
    .onFinalize(() => actions.current.preview(null)), [height]);
  return (
    <GestureDetector gesture={pan}>
    <View accessible accessibilityRole="adjustable"
      accessibilityLabel={`Position of ${name}`}
      accessibilityActions={[{ name: 'increment', label: 'Move down' }, { name: 'decrement', label: 'Move up' }]}
      onAccessibilityAction={e => move(e.nativeEvent.actionName === 'increment' ? 1 : -1)}
      style={{ width: 52, height, alignItems: 'center', justifyContent: 'center' }}>
      <Ionicons name="reorder-three" size={28} color={colors.tint} />
    </View>
    </GestureDetector>
  );
}

export function ExerciseOrder({ cards, close, save, template }: {
  template?: boolean;
  cards: Card[];
  close: () => void;
  save: (ids: string[]) => void;
}) {
  const colors = useColors();
  const { fontScale } = useWindowDimensions();
  const height = Math.max(60, Math.ceil(44 * fontScale) + Spacing.lg);
  const [rows, setRows] = useState(() => cards.slice());
  const [drag, setDrag] = useState<{ from: number; to: number } | null>(null);
  const target = (i: number, delta: number) => Math.max(0, Math.min(rows.length - 1, i + delta));
  const preview = drag ? moveRow(rows, drag.from, drag.to) : rows;
  return (
    <Modal visible presentationStyle="pageSheet" animationType="slide" onRequestClose={close}>
      <GestureHandlerRootView style={{ flex: 1 }}>
        <SafeAreaView edges={['bottom', 'left', 'right']} style={{ flex: 1, backgroundColor: colors.background }}>
          <SheetHeader
            title="Exercise order"
            left={{ label: 'Cancel', onPress: close }}
            right={{ label: 'Done', emphasis: true, onPress: () => save(rows.map(r => r.id)) }}
          />
          <ScrollView scrollEnabled={!drag} contentContainerStyle={styles.content}>
            <Text style={[Typography.subhead, { color: colors.textSecondary }]}>
              {template ? 'Drag the handles, then tap Done and save the workout.' : 'Drag the handles to reorder this workout only.'}
            </Text>
            <View style={styles.list}>
              {rows.map((row, i) => (
                <View key={row.id} style={[styles.row, {
                  height,
                  transform: [{ translateY: (preview.indexOf(row) - i) * height }],
                  backgroundColor: drag?.from === i ? colors.fillTertiary : colors.card,
                  borderColor: colors.separator,
                }]}>
                  <Text style={[Typography.body, { flex: 1 }]} numberOfLines={2}>{row.name}</Text>
                  <Handle name={row.name} height={height}
                    preview={delta => setDrag(delta === null ? null : { from: i, to: target(i, delta) })}
                    move={delta => { setDrag(null); setRows(moveRow(rows, i, target(i, delta))); }} />
                </View>
              ))}
            </View>
          </ScrollView>
        </SafeAreaView>
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  content: { padding: Spacing.lg, gap: Spacing.md },
  list: { borderRadius: Radius.large, overflow: 'hidden' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingLeft: Spacing.lg,
  },
});
