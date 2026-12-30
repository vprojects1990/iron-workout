import { useState, useMemo } from 'react';
import { Alert, Modal, View, Pressable, ScrollView, TextInput } from 'react-native';
import { Text, useColors } from '@/components/Themed';
import { Typography } from '@/constants/Typography';
import { SheetHeader } from '@/components/ui/SheetHeader';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { PlateCalculator } from './PlateCalculator';
import { db } from '@/db';
import { exercises } from '@/db/schema';
import { EQUIPMENT_LABELS, MUSCLE_LABELS } from '@/constants/Labels';
import {
  gearLabels,
  newGym,
  validGym,
  validWeight,
  activeGym,
  categories,
  type Equipment,
  type Gym,
  type Unit,
} from '@/utils/equipment';

type Props = { data: Equipment; unit: Unit; save: (data: Equipment) => boolean; close: () => void };
type Lift = { id: string; name: string; equipment: string; primaryMuscle: string };
const num = (s: string) => Number(s.trim().replace(',', '.'));
function draft(g: Gym) {
  return {
    name: g.name,
    available: g.available ?? Object.keys(gearLabels),
    unit: g.unit,
    steps: Object.fromEntries(Object.entries(g.steps).map(([k, v]) => [k, String(v)])),
    bars: Object.fromEntries(Object.entries(g.bars).map(([k, v]) => [k, String(v)])),
    customSteps: g.customSteps ?? [],
    overrides: g.overrides,
    rules: g.rules,
    plates: g.plates.map((p) => ({ weight: String(p.weight), pairs: String(p.pairs) })),
  };
}
export function EquipmentSettings({ data, unit, save, close }: Props) {
  const c = useColors();
  const [index, setIndex] = useState<number | null>(null);
  const [form, setForm] = useState(() => draft(newGym(unit, 'My gym')));
  const [calculator, setCalculator] = useState(false);
  const [search, setSearch] = useState<string | null>(null);
  const [lift, setLift] = useState<Lift | null>(null);
  const [mode, setMode] = useState<'step' | 'stack'>('step');
  const [entry, setEntry] = useState('');
  const [error, setError] = useState('');
  const active = activeGym(data);
  const list = useMemo(() => {
    try {
      return db
        .select()
        .from(exercises)
        .all()
        .filter((l) => l.equipment === 'plateLoaded' || categories.some((k) => k === l.equipment))
        .sort((a, b) => a.name.localeCompare(b.name));
    } catch {
      return [];
    }
  }, []);
  function edit(i: number) {
    setForm(draft(data.gyms[i] ?? newGym(unit, data.gyms.length ? '' : 'My gym')));
    setIndex(i);
    setError('');
  }
  function commit() {
    const g: Gym = {
      name: form.name.trim(),
      available: form.available,
      unit: form.unit,
      steps: Object.fromEntries(categories.map((k) => [k, num(form.steps[k]!)])) as Gym['steps'],
      bars: Object.fromEntries(Object.entries(form.bars).map(([k, v]) => [k, v.trim() ? num(v) : NaN])),
      customSteps: form.customSteps,
      overrides: form.overrides,
      rules: form.rules,
      plates: form.plates
        .map((p) => ({ weight: num(p.weight), pairs: num(p.pairs) }))
        .sort((a, b) => b.weight - a.weight),
    };
    if (!g.name || data.gyms.some((p, i) => i !== index && p.name.toLowerCase() === g.name.toLowerCase()))
      return Alert.alert('Choose a unique profile name');
    if (!g.available?.length) return Alert.alert('Select at least one equipment type');
    if (!validGym(g))
      return Alert.alert(
        'Check your equipment',
        'Use positive increments, distinct plate sizes and 1–20 whole pairs per size. Bars may weigh zero. Weights can have two decimal places.',
      );
    const gyms = [...data.gyms];
    gyms[index!] = g;
    if (save({ ...data, gyms, active: g.name })) setIndex(null);
  }
  function back() {
    if (lift) setLift(null);
    else if (search !== null) setSearch(null);
    else if (index !== null) setIndex(null);
    else close();
  }
  function ruleFor(l: Lift) {
    const rule = form.rules[l.id];
    setError('');
    setLift(l);
    setMode(rule && 'stack' in rule ? 'stack' : 'step');
    setEntry(rule ? ('stack' in rule ? rule.stack.join(', ') : String(rule.step)) : '');
  }
  function setRule(remove = false) {
    const rules = { ...form.rules };
    if (remove) delete rules[lift!.id];
    else if (mode === 'step') {
      if (!validWeight(num(entry))) return setError('Enter a positive increment with up to two decimal places.');
      rules[lift!.id] = { step: num(entry) };
    } else {
      const stack = [
        ...new Set(
          entry
            .trim()
            .split(/[,;\s]+/)
            .map(Number),
        ),
      ].sort((a, b) => a - b);
      if (stack.length < 2 || !stack.every(validWeight))
        return setError('Enter at least two positive weights separated by commas.');
      rules[lift!.id] = { stack };
    }
    setForm({ ...form, rules });
    setLift(null);
    setSearch(null);
  }
  const note = { ...Typography.footnote, color: c.textSecondary };
  const card = { backgroundColor: c.card, padding: 16, borderRadius: 16, gap: 10 };
  const row = { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 10 };
  const field = (label: string, v: string, onChangeText: (s: string) => void) => (
    <TextInput
      accessibilityLabel={label}
      style={[
        Typography.body,
        {
          backgroundColor: c.fillTertiary,
          color: c.text,
          borderRadius: 10,
          paddingHorizontal: 12,
          minHeight: 44,
          width: 96,
          textAlign: 'center',
        },
      ]}
      value={v}
      onChangeText={onChangeText}
      keyboardType="decimal-pad"
      selectTextOnFocus
    />
  );
  const action = (label: string, onPress: () => void, primary = false) => (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={{
        minHeight: 46,
        justifyContent: 'center',
        borderRadius: 12,
        backgroundColor: primary ? c.buttonPrimary : 'transparent',
        alignItems: primary ? 'center' : 'flex-start',
      }}
    >
      <Text style={[Typography.headline, { color: primary ? c.buttonPrimaryText : c.tint }]}>{label}</Text>
    </Pressable>
  );
  const title = lift
    ? 'Exercise rule'
    : search !== null
      ? 'Choose exercise'
      : index !== null
        ? 'Gym profile'
        : 'Equipment';
  const matches =
    search === null
      ? []
      : list.filter((l) =>
          (l.name + ' ' + l.equipment + ' ' + l.primaryMuscle).toLowerCase().includes(search.toLowerCase().trim()),
        );
  return (
    <Modal visible presentationStyle="pageSheet" animationType="slide" onRequestClose={back}>
      <View style={{ flex: 1, backgroundColor: c.groupedBackground }}>
        <SheetHeader
          title={title}
          left={{ label: index === null ? 'Done' : lift || search !== null ? 'Back' : 'Cancel', onPress: back }}
          right={
            index !== null && search === null ? { label: 'Save', onPress: commit, emphasis: true } : undefined
          }
        />
        <ScrollView
          key={title}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          automaticallyAdjustKeyboardInsets
          contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: 70 }}
        >
          {index === null ? (
            <>
              <View style={card}>
                <Text style={Typography.title3}>Gym profiles</Text>
                <Text style={note}>
                  Choose the equipment used for suggestions and plate calculations. Logged weights stay unchanged.
                </Text>
                {action((!active ? '✓  ' : '') + 'Standard increments', () => save({ ...data, active: null }))}
                {data.gyms.map((g, i) => (
                  <View key={g.name} style={[row, { borderTopWidth: 1, borderColor: c.separator }]}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityState={{ selected: active === g }}
                      style={{ flex: 1, minHeight: 54, justifyContent: 'center' }}
                      onPress={() => save({ ...data, active: g.name })}
                    >
                      <Text style={Typography.headline}>
                        {active === g ? '✓  ' : ''}
                        {g.name}
                      </Text>
                      <Text style={note}>
                        {g.unit} · {Object.keys(g.rules).length} exercise rules
                      </Text>
                    </Pressable>
                    {action('Edit', () => edit(i))}
                  </View>
                ))}
                {action('Add gym profile', () => edit(data.gyms.length), true)}
              </View>
              <View style={card}>
                <Text style={Typography.headline}>Barbell loading</Text>
                <Text style={note}>
                  {active?.name ?? 'Default equipment'} · {active?.plates.length ?? newGym(unit, '').plates.length} plate sizes
                </Text>
                {action('Plate calculator', () => setCalculator(true))}
              </View>
            </>
          ) : lift ? (
            <View style={card}>
              <Text style={Typography.title3}>{lift.name}</Text>
              <Text style={note}>
                {gearLabels[form.overrides?.[lift.id]?.type ?? lift.equipment]} · {MUSCLE_LABELS[lift.primaryMuscle]} · {form.unit}
              </Text>
              <SegmentedControl
                options={[
                  { label: 'Increment', value: 'step' },
                  { label: 'Weight stack', value: 'stack' },
                ]}
                selectedValue={mode}
                onValueChange={(m) => {
                  setMode(m);
                  setEntry('');
                  setError('');
                }}
              />
              <Text style={note}>
                {mode === 'step'
                  ? 'Add this much to the last working weight.'
                  : 'Enter the available weights from the pin-loaded machine. Separate weights with commas and use a decimal point for fractions.'}
              </Text>
              <TextInput
                accessibilityLabel="Rule weights"
                value={entry}
                onChangeText={setEntry}
                keyboardType={mode === 'step' ? 'decimal-pad' : 'default'}
                multiline={mode === 'stack'}
                placeholder={mode === 'step' ? '2.5' : '40, 47, 54, 61, 68, 75, 82'}
                placeholderTextColor={c.textSecondary}
                style={[
                  Typography.body,
                  { backgroundColor: c.fillTertiary, color: c.text, padding: 12, minHeight: 52, borderRadius: 10 },
                ]}
              />
              {!!error && <Text style={{ color: c.error }}>{error}</Text>}
              {action('Apply to profile', () => setRule(), true)}
              {form.rules[lift.id] && action('Use equipment default', () => setRule(true))}
            </View>
          ) : search !== null ? (
            <View style={card}>
              <TextInput
                accessibilityLabel="Find exercise"
                placeholder="Exercise, muscle or equipment"
                placeholderTextColor={c.textSecondary}
                style={[
                  Typography.body,
                  { color: c.text, backgroundColor: c.fillTertiary, minHeight: 46, padding: 10, borderRadius: 10 },
                ]}
                value={search}
                onChangeText={setSearch}
                clearButtonMode="while-editing"
              />
              {!matches.length && <Text style={note}>No matching weighted exercises.</Text>}
              {matches.map((l) => (
                <Pressable
                  key={l.id}
                  accessibilityRole="button"
                  onPress={() => ruleFor(l)}
                  style={{
                    minHeight: 54,
                    justifyContent: 'center',
                    borderBottomWidth: 1,
                    borderColor: c.separator,
                  }}
                >
                  <Text style={Typography.headline}>{l.name}</Text>
                  <Text style={note}>
                    {gearLabels[form.overrides?.[l.id]?.type ?? l.equipment]} · {MUSCLE_LABELS[l.primaryMuscle]}
                  </Text>
                </Pressable>
              ))}
            </View>
          ) : (
            <>
              <View style={card}>
                <Text style={Typography.headline}>Profile name</Text>
                <TextInput
                  accessibilityLabel="Profile name"
                  placeholder="Gym name"
                  placeholderTextColor={c.textSecondary}
                  value={form.name}
                  onChangeText={(name) => setForm({ ...form, name })}
                  style={[
                    Typography.body,
                    {
                      minHeight: 44,
                      color: c.text,
                      backgroundColor: c.fillTertiary,
                      paddingHorizontal: 12,
                      borderRadius: 10,
                    },
                  ]}
                />
                {index === data.gyms.length && !Object.keys(form.rules).length ? (
                  <SegmentedControl
                    options={[
                      { label: 'kg', value: 'kg' },
                      { label: 'lbs', value: 'lbs' },
                    ]}
                    selectedValue={form.unit}
                    onValueChange={(u) => setForm(draft(newGym(u, form.name)))}
                  />
                ) : (
                  <Text>Equipment unit · {form.unit}</Text>
                )}
                <Text style={note}>
                  Saving activates this profile. Changing units on a new profile resets equipment defaults.
                </Text>
              </View>
              <View style={card}>
                <Text style={Typography.headline}>Available equipment</Text>
                <Text style={note}>Filter exercise replacements at this gym.</Text>
                {Object.entries(gearLabels).map(([key, label]) => {
                  const checked = form.available.includes(key);
                  return (
                    <Pressable key={key} accessibilityRole="checkbox" accessibilityLabel={label}
                      accessibilityState={{ checked }} style={[row, { minHeight: 44 }]}
                      onPress={() => setForm({ ...form, available: checked
                        ? form.available.filter(k => k !== key) : [...form.available, key] })}>
                      <Text style={[Typography.body, { flex: 1 }]}>{label}</Text>
                      <Text style={{ color: checked ? c.tint : c.textSecondary }}>{checked ? '✓' : '—'}</Text>
                    </Pressable>
                  );
                })}
              </View>
              <View style={card}>
                <Text style={Typography.headline}>Weight increments · {form.unit}</Text>
                {categories.map((k) => (
                  <View key={k} style={row}>
                    <Text style={[Typography.body, { flex: 1 }]}>{EQUIPMENT_LABELS[k]}</Text>
                    {field(k + ' increment', form.steps[k]!, (v) =>
                      setForm({ ...form, customSteps: [...new Set([...form.customSteps, k])], steps: { ...form.steps, [k]: v } }),
                    )}
                  </View>
                ))}
                <Text style={note}>Use the total increase for a barbell and the increase per dumbbell.</Text>
              </View>
              <View style={card}>
                <Text style={Typography.headline}>Exercise rules</Text>
                <Text style={note}>Override the increment or enter a pin-loaded machine’s weight stack.</Text>
                {Object.entries(form.rules).map(([id, r]) => (
                  <Pressable
                    key={id}
                    accessibilityRole="button"
                    style={{ minHeight: 48 }}
                    onPress={() => {
                      const l = list.find((l) => l.id === id);
                      if (l) {
                        setSearch('');
                        ruleFor(l);
                      }
                    }}
                  >
                    <Text style={Typography.headline}>{list.find((l) => l.id === id)?.name ?? id}</Text>
                    <Text style={note}>
                      {'stack' in r ? r.stack.join(' · ') : '+' + r.step} {form.unit}
                    </Text>
                  </Pressable>
                ))}
                {action('Add exercise rule', () => setSearch(''))}
              </View>
              <View style={card}>
                <Text style={Typography.headline}>Bar weights · {form.unit}</Text>
                {Object.entries(form.bars).map(([k, v]) => (
                  <View key={k} style={row}>
                    <Text style={[Typography.body, { flex: 1 }]}>{k}</Text>
                    {field(k + ' weight', v, (value) => setForm({ ...form, bars: { ...form.bars, [k]: value } }))}
                  </View>
                ))}
              </View>
              <View style={card}>
                <Text style={Typography.headline}>Plate inventory</Text>
                <Text style={note}>Weight per plate ({form.unit}) and number of matching pairs.</Text>
                <View style={row}>
                  <Text style={{ width: 96 }}>Weight</Text>
                  <Text>Pairs</Text>
                </View>
                {form.plates.map((p, i) => (
                  <View key={i} style={row}>
                    {(['weight', 'pairs'] as const).map((k) => (
                      <View key={k}>
                        {field('Plate ' + (i + 1) + ' ' + k, p[k], (v) =>
                          setForm({
                            ...form,
                            plates: form.plates.map((x, j) => (i === j ? { ...x, [k]: v } : x)),
                          }),
                        )}
                      </View>
                    ))}
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={'Remove plate ' + (i + 1)}
                      style={{ minHeight: 44, minWidth: 44, justifyContent: 'center', alignItems: 'center' }}
                      onPress={() => setForm({ ...form, plates: form.plates.filter((_, j) => j !== i) })}
                    >
                      <Text style={{ color: c.tint, fontSize: 24 }}>−</Text>
                    </Pressable>
                  </View>
                ))}
                {form.plates.length < 16 &&
                  action('Add plate size', () =>
                    setForm({ ...form, plates: [...form.plates, { weight: '', pairs: '1' }] }),
                  )}
              </View>
              {action('Save and activate', commit, true)}
              {index < data.gyms.length &&
                action('Delete profile', () =>
                  Alert.alert('Delete this gym profile?', 'Your logged workouts will stay unchanged.', [
                    { text: 'Cancel' },
                    {
                      text: 'Delete',
                      style: 'destructive',
                      onPress: () => {
                        if (
                          save({
                            ...data,
                            active: data.gyms[index]?.name === data.active ? null : data.active,
                            gyms: data.gyms.filter((_, j) => j !== index),
                          })
                        )
                          setIndex(null);
                      },
                    },
                  ]),
                )}
            </>
          )}
        </ScrollView>
        {calculator && <PlateCalculator initial="" unit={unit} close={() => setCalculator(false)} />}
      </View>
    </Modal>
  );
}
