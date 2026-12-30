import { GearSelector } from './GearSelector';
import { useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, TextInput, View } from 'react-native';
import Storage from 'expo-sqlite/kv-store';
import { Text, useColors } from '@/components/Themed';
import { SheetHeader } from '@/components/ui/SheetHeader';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Typography } from '@/constants/Typography';
import { getPreferences } from '@/utils/personalisation';
import { gearChoice, activeGym, newGym, validWeight, convertLoad, type Unit } from '@/utils/equipment';
import { warmLoads, type WarmTarget } from '@/utils/warmups';
import type { WorkoutExercise } from '@/types';
import { convertToKg } from '@/hooks/useSettings';

type Props = {
  exercise: WorkoutExercise;
  unit: Unit;
  initial: number | null;
  apply: (targets: WarmTarget[]) => void;
};
const number = (text: string) => Number(text.replace(',', '.'));
export function WarmupAction(props: Props) {
  const [last, setLast] = useState<{ weight: number; bar: string }>();
  const [open, setOpen] = useState(false);
  const c = useColors();
  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={'Warm-up for ' + props.exercise.name}
        style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 6 }}
      >
        <Text style={[Typography.subhead, { color: c.tint, fontWeight: '600' }]}>Warm-up</Text>
      </Pressable>
      {open && (
        <Preview
          {...props}
          initial={last?.weight ?? props.initial}
          initialBar={last?.bar}
          remember={setLast}
          close={() => setOpen(false)}
        />
      )}
    </>
  );
}

function Preview({
  exercise,
  unit,
  initial,
  apply,
  close,
  initialBar,
  remember,
}: Props & {
  close: () => void;
  initialBar?: string;
  remember: (value: { weight: number; bar: string } | undefined) => void;
}) {
  const c = useColors();
  const prefs = getPreferences();
  const gym = useMemo(() => activeGym(prefs.equipment) ?? newGym(unit, 'Standard'), [prefs.equipment, unit]);
  const choice = gearChoice(prefs.equipment, exercise.exerciseId);
  const gear = choice?.type ?? exercise.equipment;
  const [mode, setMode] = useState('rounded');
  const key = 'warmCount.' + exercise.exerciseId;
  const current = exercise.sets.filter((s) => s.isWarmup);
  const [count, setCount] = useState(() => {
    if (current.length) return String(Math.min(current.length, 2));
    try {
      const saved = prefs.rememberWarmups && Storage.getItemSync(key);
      if (saved === '0' || saved === '1' || saved === '2') return saved;
    } catch {}
    return '2';
  });
  const [work, setWork] = useState(initial ? String(convertLoad(initial, 'kg', unit)) : '');
  const [bar, setBar] = useState(initialBar ?? 'Olympic');
  const [weights, setWeights] = useState<string[]>(() =>
    current.map((s) => (s.weight === null ? '' : String(convertLoad(s.weight, 'kg', unit)))),
  );
  const [reps, setReps] = useState([String(current[0]?.reps ?? 8), String(current[1]?.reps ?? 6)]);
  const working = number(work);
  const suggestions = useMemo(
    () =>
      validWeight(working)
        ? warmLoads(gym, exercise.exerciseId, gear, unit, working, bar, mode === 'exact', choice?.baseKg)
        : [null, null],
    [gym, exercise, unit, working, bar, mode, gear, choice],
  );
  const rows = suggestions
    .slice(0, Number(count))
    .map((n, i) => ({ text: weights[i] ?? String(n ?? ''), reps: Number(reps[i]) }));
  const valid =
    (!rows.length || validWeight(working)) &&
    rows.every(({ text, reps }, i) => {
      const w = number(text);
      return (
        validWeight(w) &&
        w < working &&
        (!i || w > number(rows[i - 1]!.text)) &&
        Number.isInteger(reps) &&
        reps > 0 &&
        reps <= 999
      );
    }) &&
    exercise.sets.length - current.length + rows.length <= 100;
  const note = { ...Typography.footnote, color: c.textSecondary };
  const input = {
    ...Typography.headline,
    color: c.text,
    backgroundColor: c.fillTertiary,
    borderRadius: 10,
    padding: 12,
    minHeight: 46,
  };
  const row = { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 12 };
  const card = { backgroundColor: c.card, borderRadius: 16, padding: 12, gap: 8 };
  function save() {
    if (!valid) return;
    if (prefs.rememberWarmups)
      try {
        Storage.setItemSync(key, count);
      } catch {}
    remember(rows.length ? { weight: convertToKg(working, unit), bar } : undefined);
    apply(rows.map((r) => ({ weight: convertToKg(number(r.text), unit), reps: r.reps })));
    close();
  }
  return (
    <Modal visible presentationStyle="pageSheet" animationType="slide" onRequestClose={close}>
      <View style={{ flex: 1, backgroundColor: c.groupedBackground }}>
        <SheetHeader title="Warm-up" left={{ label: 'Cancel', onPress: close }} />
        <ScrollView
          automaticallyAdjustKeyboardInsets
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: 64 }}
        >
          <Text style={Typography.title3}>{exercise.name}</Text>
          <SegmentedControl
            options={[
              { label: 'None', value: '0' },
              { label: '1 warm-up', value: '1' },
              { label: '2 warm-ups', value: '2' },
            ]}
            selectedValue={count}
            onValueChange={setCount}
          />
          {!!rows.length && (
            <>
              <View style={card}>
                <View style={row}>
                  <Text style={[Typography.headline, { flex: 1 }]}>Working weight ({unit})</Text>
                  <TextInput
                    accessibilityLabel="Working weight"
                    value={work}
                    selectTextOnFocus
                    keyboardType="decimal-pad"
                    onChangeText={(v) => {
                      setWork(v);
                      setWeights([]);
                    }}
                    style={[input, { width: 95 }]}
                  />
                </View>
                <GearSelector exercise={exercise} unit={unit} onChange={() => setWeights([])} />
                <SegmentedControl
                  options={[
                    { label: 'Rounded', value: 'rounded' },
                    { label: 'Exact %', value: 'exact' },
                  ]}
                  selectedValue={mode}
                  onValueChange={(v) => {
                    setMode(v);
                    setWeights([]);
                  }}
                />
                {gear === 'barbell' && mode === 'rounded' && (
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    keyboardShouldPersistTaps="handled"
                  >
                    {Object.entries(gym.bars).map(([name, w]) => (
                      <Pressable
                        key={name}
                        accessibilityRole="button"
                        accessibilityState={{ selected: name === bar }}
                        onPress={() => {
                          setBar(name);
                          setWeights([]);
                        }}
                        style={{
                          backgroundColor: name === bar ? c.tint : c.fillTertiary,
                          padding: 12,
                          borderRadius: 10,
                          marginRight: 6,
                        }}
                      >
                        <Text style={[Typography.subhead, { color: name === bar ? 'white' : c.text }]}>
                          {name} · {w} {gym.unit}
                        </Text>
                      </Pressable>
                    ))}
                  </ScrollView>
                )}
                {gear === 'plateLoaded' && mode === 'rounded' && (
                  <Text style={note}>Starting resistance · {convertLoad(choice?.baseKg ?? 0, 'kg', unit)} {unit} plus matched plate pairs</Text>
                )}
                <Text style={note}>Used for this calculation only. Your working sets stay unchanged.</Text>
              </View>
              {rows.map((r, i) => (
                <View key={i} style={card}>
                  <View style={row}>
                    <Text style={[Typography.headline, { flex: 1 }]}>
                      W{i + 1} · {i ? '80%' : '50%'}
                    </Text>
                    <Text style={note}>
                      {i ? '6' : '8–10'} reps · {prefs.autoRest ? '60 sec rest' : 'Timer off'}
                    </Text>
                  </View>
                  <View style={{ height: 6, backgroundColor: c.fillTertiary, borderRadius: 3 }}>
                    <View
                      style={{
                        height: 6,
                        borderRadius: 3,
                        backgroundColor: c.tint,
                        width: `${validWeight(working) && validWeight(number(r.text)) ? Math.min(100, (number(r.text) / working) * 100) : 0}%`,
                      }}
                    />
                  </View>
                  <View style={row}>
                    <TextInput
                      accessibilityLabel={'Warm-up ' + (i + 1) + ' weight'}
                      style={[input, { flex: 1 }]}
                      selectTextOnFocus
                      keyboardType="decimal-pad"
                      value={r.text}
                      onChangeText={(v) => {
                        const next = weights.slice();
                        next[i] = v;
                        setWeights(next);
                      }}
                    />
                    <Text>{unit}</Text>
                    <TextInput
                      accessibilityLabel={'Warm-up ' + (i + 1) + ' reps'}
                      style={[input, { flex: 1 }]}
                      selectTextOnFocus
                      keyboardType="number-pad"
                      value={reps[i]}
                      onChangeText={(v) => setReps(reps.map((s, j) => (i === j ? v : s)))}
                    />
                    <Text>reps</Text>
                  </View>
                </View>
              ))}
              <Text style={note}>
                {valid
                  ? mode === 'exact'
                    ? 'Exact percentages before manual edits.'
                    : 'Suggested weights are rounded for your equipment.'
                  : 'Enter increasing weights below the working weight and whole reps. If there is no lighter load, choose fewer sets.'}
              </Text>
            </>
          )}
          {!!current.length && (
            <Text style={note}>
              This replaces the {current.length} unlogged warm-up {current.length === 1 ? 'set' : 'sets'} on this
              exercise.
            </Text>
          )}
          <Pressable
            accessibilityRole="button"
            disabled={!valid}
            onPress={save}
            style={{
              opacity: valid ? 1 : 0.45,
              backgroundColor: c.tint,
              borderRadius: 12,
              padding: 16,
              alignItems: 'center',
            }}
          >
            <Text style={[Typography.headline, { color: 'white' }]}>
              {rows.length ? 'Apply warm-ups' : current.length ? 'Remove warm-ups' : 'Continue without warm-ups'}
            </Text>
          </Pressable>
        </ScrollView>
      </View>
    </Modal>
  );
}
