import { useMemo, useState } from 'react';
import { FlatList, Modal, Pressable, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Text, useColors } from '@/components/Themed';
import { SheetHeader, SegmentedControl } from '@/components/ui';
import { MUSCLE_LABELS } from '@/constants/Labels';
import { Typography } from '@/constants/Typography';
import { haptics } from '@/utils/haptics';

type Lift = { id: string; name: string; muscle: string; history: readonly unknown[] };
const muscle = (lift: Lift) => MUSCLE_LABELS[lift.muscle] ?? lift.muscle;
export function LiftPicker({
  lifts,
  selected,
  choose,
}: {
  lifts: Lift[];
  selected: Lift;
  choose: (id: string) => void;
}) {
  const c = useColors();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<'recent' | 'name'>('recent');
  const results = useMemo(() => {
    const terms = query.toLowerCase().trim().split(/\s+/);
    const rows = lifts.filter((l) => {
      const text = (l.name + ' ' + muscle(l)).toLowerCase();
      return terms.every((t) => text.includes(t));
    });
    return sort === 'recent' ? rows : rows.sort((a, b) => a.name.localeCompare(b.name));
  }, [lifts, query, sort]);
  const close = () => setOpen(false);
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={'Choose exercise, ' + selected.name}
        onPress={() => {
          setQuery('');
          setOpen(true);
          haptics.selection();
        }}
        style={{
          minHeight: 48,
          borderRadius: 12,
          backgroundColor: c.fillTertiary,
          paddingHorizontal: 14,
          paddingVertical: 10,
          flexDirection: 'row',
          gap: 10,
          alignItems: 'center',
        }}
      >
        <Ionicons name="barbell-outline" size={21} color={c.tint} />
        <Text style={[Typography.headline, { flex: 1 }]}>{selected.name}</Text>
        <Ionicons name="chevron-down" size={18} color={c.tint} />
      </Pressable>
      {open && (
        <Modal visible presentationStyle="pageSheet" animationType="slide" onRequestClose={close}>
          <View style={{ flex: 1, backgroundColor: c.groupedBackground }}>
            <SheetHeader title="Choose exercise" right={{ label: 'Cancel', onPress: close }} />
            <View style={{ padding: 16, gap: 12 }}>
              <View
                style={{
                  flexDirection: 'row',
                  gap: 8,
                  paddingHorizontal: 12,
                  alignItems: 'center',
                  borderRadius: 12,
                  backgroundColor: c.card,
                }}
              >
                <Ionicons name="search" size={20} color={c.textSecondary} />
                <TextInput
                  accessibilityLabel="Search exercises"
                  placeholder="Search exercise or muscle"
                  placeholderTextColor={c.textSecondary}
                  value={query}
                  onChangeText={setQuery}
                  clearButtonMode="while-editing"
                  autoCorrect={false}
                  returnKeyType="search"
                  style={[Typography.body, { minHeight: 46, color: c.text, flex: 1 }]}
                />
              </View>
              <SegmentedControl
                options={[
                  { label: 'Recently trained', value: 'recent' },
                  { label: 'A–Z', value: 'name' },
                ]}
                selectedValue={sort}
                onValueChange={setSort}
              />
            </View>
            <FlatList
              key={sort}
              data={results}
              keyExtractor={(l) => l.id}
              automaticallyAdjustKeyboardInsets
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="on-drag"
              contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 40 }}
              ListEmptyComponent={
                <Text style={{ textAlign: 'center', color: c.textSecondary }}>
                  No matching lifts. Try another exercise or muscle.
                </Text>
              }
              renderItem={({ item }) => (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={item.name}
                  accessibilityState={{ selected: item.id === selected.id }}
                  onPress={() => {
                    choose(item.id);
                    haptics.selection();
                    close();
                  }}
                  style={({ pressed }) => ({
                    backgroundColor: pressed ? c.fillSecondary : c.card,
                    borderRadius: 12,
                    marginBottom: 6,
                    padding: 14,
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 8,
                  })}
                >
                  <View style={{ flex: 1, gap: 4 }}>
                    <Text style={Typography.headline}>{item.name}</Text>
                    <Text style={[Typography.footnote, { color: c.textSecondary }]}>
                      {muscle(item)} · {item.history.length} {item.history.length === 1 ? 'session' : 'sessions'}
                    </Text>
                  </View>
                  {item.id === selected.id && <Ionicons name="checkmark-circle" color={c.tint} size={22} />}
                </Pressable>
              )}
            />
          </View>
        </Modal>
      )}
    </>
  );
}
