import React, { useState } from 'react';
import { Modal, Pressable, ScrollView, View } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Text, useColors } from '@/components/Themed';
import { moveRow } from '@/utils/workoutFlow';

type Card = { id: string; name: string };
const height = 60;

function Handle({ name, move, preview }: {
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
    .onFinalize(() => actions.current.preview(null)), []);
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

export function ExerciseOrder({ cards, close, save }: {
  cards: Card[];
  close: () => void;
  save: (ids: string[]) => void;
}) {
  const colors = useColors();
  const [rows, setRows] = useState(() => cards.slice());
  const [drag, setDrag] = useState<{ from: number; to: number } | null>(null);
  const target = (i: number, delta: number) => Math.max(0, Math.min(rows.length - 1, i + delta));
  const preview = drag ? moveRow(rows, drag.from, drag.to) : rows;
  return (
    <Modal visible presentationStyle="pageSheet" animationType="slide" onRequestClose={close}>
      <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaView style={{ flex: 1, padding: 20, backgroundColor: colors.background }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Pressable accessibilityRole="button" hitSlop={10} onPress={close}><Text style={{ color: colors.tint }}>Cancel</Text></Pressable>
          <Text style={{ fontWeight: '600', fontSize: 17 }}>Exercise order</Text>
          <Pressable accessibilityRole="button" hitSlop={10} onPress={() => save(rows.map(r => r.id))}><Text style={{ color: colors.tint }}>Done</Text></Pressable>
        </View>
        <Text style={{ color: colors.textSecondary, marginVertical: 20 }}>Drag the handles to reorder this workout only.</Text>
        <ScrollView scrollEnabled={!drag}>
          {rows.map((row, i) => (
            <View key={row.id} style={{ height, flexDirection: 'row', alignItems: 'center',
              transform: [{ translateY: (preview.indexOf(row) - i) * height }],
              backgroundColor: drag?.from === i ? colors.fillTertiary : colors.card,
              borderBottomWidth: 1, borderColor: colors.separator, paddingLeft: 14 }}>
              <Text style={{ flex: 1 }} numberOfLines={2}>{row.name}</Text>
              <Handle name={row.name}
                preview={delta => setDrag(delta === null ? null : { from: i, to: target(i, delta) })}
                move={delta => { setDrag(null); setRows(moveRow(rows, i, target(i, delta))); }} />
            </View>
          ))}
        </ScrollView>
      </SafeAreaView>
      </GestureHandlerRootView>
    </Modal>
  );
}
