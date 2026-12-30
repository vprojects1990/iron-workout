import { useMemo, useState } from 'react';
import { Modal, View, ScrollView, Pressable, TextInput } from 'react-native';
import { Text, useColors } from '@/components/Themed';
import { SheetHeader } from '@/components/ui/SheetHeader';
import { Chip } from '@/components/ui/Chip';
import { Typography } from '@/constants/Typography';
import { activeGym, newGym, calculatePlates, convertLoad, validWeight, type Unit } from '@/utils/equipment';
import { getPreferences } from '@/utils/personalisation';

export function PlateCalculator({
  initial,
  unit,
  close,
  apply,
}: {
  initial: string;
  unit: Unit;
  close: () => void;
  apply?: (n: string) => void;
}) {
  const c = useColors();
  const [gym] = useState(() => activeGym(getPreferences().equipment) ?? newGym(unit, 'Default equipment'));
  const [bar, setBar] = useState('Olympic');
  const [target, setTarget] = useState(
    initial ? String(convertLoad(Number(initial.replace(',', '.')), unit, gym.unit)) : '',
  );
  const n = Number(target.replace(',', '.'));
  const base = gym.bars[bar]!;
  const results = useMemo(() => (validWeight(n) ? calculatePlates(base, gym.plates, n) : []), [base, gym, n]);
  const note = { ...Typography.footnote, color: c.textSecondary };
  return (
    <Modal visible presentationStyle="pageSheet" animationType="slide" onRequestClose={close}>
      <View style={{ flex: 1, backgroundColor: c.groupedBackground }}>
        <SheetHeader title="Plate calculator" right={{ label: 'Done', onPress: close }} />
        <ScrollView
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets
          contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 70 }}
        >
          <Text style={note}>
            {gym.name} · {gym.unit} · Check the bar weight before loading.
          </Text>
          <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
            {Object.entries(gym.bars).map(([name, value]) => (
              <Chip key={name} label={name + ' · ' + value} selected={name === bar} onPress={() => setBar(name)} />
            ))}
          </View>
          <View style={{ backgroundColor: c.card, borderRadius: 16, padding: 16, gap: 8 }}>
            <Text style={Typography.headline}>Target including bar ({gym.unit})</Text>
            <TextInput
              accessibilityLabel="Target weight"
              style={[Typography.title1, { color: c.text, minHeight: 48 }]}
              keyboardType="decimal-pad"
              selectTextOnFocus
              value={target}
              onChangeText={setTarget}
              placeholder="Enter weight"
              placeholderTextColor={c.textSecondary}
            />
          </View>
          {!results.length ? (
            <Text style={note}>Enter a positive weight up to 1,000 with at most two decimal places.</Text>
          ) : results[0]!.total !== n ? (
            <Text style={note}>That load is unavailable. Closest options with your plates</Text>
          ) : null}
          {results.map(({ total, side }) => {
            const value = convertLoad(total, gym.unit, unit);
            return (
              <View key={total} style={{ backgroundColor: c.card, borderRadius: 16, padding: 16, gap: 10 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                  <Text style={Typography.title2}>
                    {total} {gym.unit}
                  </Text>
                  <Text style={[Typography.subhead, { color: total === n ? c.successText : c.textSecondary }]}>
                    {total === n ? 'Exact load' : total < n ? 'Lighter' : 'Heavier'}
                  </Text>
                </View>
                <View style={{ height: 76, justifyContent: 'center' }}>
                  <View style={{ height: 7, backgroundColor: c.textSecondary, borderRadius: 4 }} />
                  <View
                    style={{
                      position: 'absolute',
                      width: '100%',
                      flexDirection: 'row',
                      justifyContent: 'center',
                      gap: 6,
                    }}
                  >
                    {[true, false]
                      .map((reverse) => (
                        <View
                          key={String(reverse)}
                          style={{
                            width: '36%',
                            flexDirection: reverse ? 'row-reverse' : 'row',
                            alignItems: 'center',
                            gap: 2,
                          }}
                        >
                          {side.flatMap(([w, count]) =>
                            Array.from({ length: count }, (_, i) => (
                              <View
                                key={w + '-' + i}
                                style={{
                                  width: 10,
                                  flexShrink: 1,
                                  height: 24 + 46 * Math.sqrt(w / Math.max(1, ...gym.plates.map((p) => p.weight))),
                                  borderRadius: 3,
                                  backgroundColor:
                                    gym.plates.findIndex((p) => p.weight === w) % 2 ? c.textSecondary : c.tint,
                                }}
                              />
                            )),
                          )}
                        </View>
                      ))
                      .flatMap((v, i) => (i ? [<View key="shaft" style={{ width: '18%' }} />, v] : [v]))}
                  </View>
                </View>
                <Text style={Typography.headline}>
                  {Math.round((total - base) * 500) / 1000} {gym.unit} per side
                </Text>
                {side.length ? (
                  side.map(([weight, count]) => (
                    <Text style={Typography.body} key={weight}>
                      {weight} {gym.unit} × {count}
                    </Text>
                  ))
                ) : (
                  <Text>Bar only</Text>
                )}
                {apply && value > 0 && value <= 1000 && (
                  <Pressable
                    accessibilityRole="button"
                    style={{
                      minHeight: 46,
                      backgroundColor: c.buttonPrimary,
                      borderRadius: 12,
                      justifyContent: 'center',
                      alignItems: 'center',
                    }}
                    onPress={() => {
                      apply(String(value));
                      close();
                    }}
                  >
                    <Text style={[Typography.headline, { color: c.buttonPrimaryText }]}>
                      Use {value} {unit}
                    </Text>
                  </Pressable>
                )}
              </View>
            );
          })}
        </ScrollView>
      </View>
    </Modal>
  );
}
