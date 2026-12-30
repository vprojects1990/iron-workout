import {EquipmentSettings} from './EquipmentSettings';
import { useState, useSyncExternalStore, type ReactNode } from 'react';
import { Alert, Modal, Pressable, ScrollView, StyleSheet, Switch, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { eq } from 'drizzle-orm';
import { db } from '@/db';
import { userSettings } from '@/db/schema';
import { Text, useColors } from '@/components/Themed';
import { Chip } from '@/components/ui/Chip';
import { SegmentedControl, SheetHeader } from '@/components/ui';
import { MacroTargetsForm } from '@/components/nutrition/MacroTargetsForm';
import type { useMacroTargets } from '@/hooks/useMealTracking';
import { convertWeight, convertToKg, type WeightUnit } from '@/hooks/useSettings';
import { Typography } from '@/constants/Typography';
import { Radius, Spacing } from '@/constants/Spacing';
import { applyPreferences, getPreferences, restDuration, subscribePreferences, type Preferences } from '@/utils/personalisation';
import { logError } from '@/utils/errorLog';

const presets = [30, 60, 90, 120, 150, 180];
const metrics = ['currentKg', 'goalKg', 'weeklyKg'] as const;
const labels = ['Current weight', 'Target weight', 'Weekly change'];
const toggles = {
  showWarmups: 'Show warm-up action', rememberWarmups: 'Remember warm-up count',
  autoRest: 'Automatic rest timer', timerSound: 'Timer sound', timerVibration: 'Timer vibration',
  haptics: 'Haptic feedback', completionSound: 'Workout completion sound',
};

function update(patch: Partial<Preferences>) {
  const next = { ...getPreferences(), ...patch };
  try {
    db.update(userSettings).set({ personalisation: JSON.stringify(next) }).where(eq(userSettings.id, 'default')).run();
    applyPreferences(next);
    return true;
  } catch (error) {
    logError('save-preferences', error);
    Alert.alert('Couldn’t save settings', 'Please try again.');
    return false;
  }
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  const colors = useColors();
  return (
    <View style={{ marginBottom: Spacing.xl }}>
      <Text accessibilityRole="header" style={[styles.heading, { color: colors.textSecondary }]}>{title}</Text>
      <View style={{ paddingHorizontal: Spacing.lg, backgroundColor: colors.card, borderRadius: Radius.large }}>{children}</View>
    </View>
  );
}

type Props = {
  nutrition: ReturnType<typeof useMacroTargets>;
  unit: WeightUnit;
  rest: number;
  onUnit: (unit: WeightUnit) => void;
  onRest: (seconds: number) => Promise<void>;
};

export function PersonalSettings({ nutrition, unit, rest, onUnit, onRest }: Props) {
  const colors = useColors();
  const [equipmentOpen,setEquipmentOpen]=useState(false);
  const prefs = useSyncExternalStore(subscribePreferences, getPreferences);
  const [sheet, setSheet] = useState<'rest' | 'body' | 'nutrition' | null>(null);
  const [seconds, setSeconds] = useState('');
  const [values, setValues] = useState<string[]>([]);
  const [direction, setDirection] = useState<'lose' | 'maintain' | 'gain'>('maintain');
  const [goalChanged, setGoalChanged] = useState(false);
  const [saving, setSaving] = useState(false);
  const targets = nutrition.targets ?? { calories: 2000, protein: 150, carbs: 250, fat: 65 };
  const close = () => setSheet(null);
  const display = (kg: number | null) => kg === null ? '' : String(Math.round(convertWeight(kg, unit) * 100) / 100);
  const openBody = () => {
    setGoalChanged(false);
    setValues(metrics.map(key => display(prefs[key] === null ? null : Math.abs(prefs[key]!))));
    setDirection(prefs.weeklyKg === null || prefs.weeklyKg === 0 ? 'maintain' : prefs.weeklyKg < 0 ? 'lose' : 'gain');
    setSheet('body');
  };
  const saveBody = () => {
    const patch: Partial<Preferences> = {};
    for (const [i, key] of metrics.entries()) {
      const raw = values[i].trim().replace(',', '.');
      if (key === 'weeklyKg' && direction === 'maintain') {
        patch.weeklyKg = prefs.weeklyKg === null && !goalChanged ? null : 0;
        continue;
      }
      if (!raw && key !== 'weeklyKg') { patch[key] = null; continue; }
      if (!/^\d{1,4}(\.\d{1,2})?$/.test(raw) || Number(raw) <= 0) {
        Alert.alert('Check ' + labels[i].toLowerCase(), 'Enter a positive number with up to two decimal places.');
        return;
      }
      const original = prefs[key];
      const magnitude = original !== null && display(Math.abs(original)) === raw
        ? Math.abs(original) : convertToKg(Number(raw), unit);
      patch[key] = key === 'weeklyKg' && direction === 'lose' ? -magnitude : magnitude;
    }
    if (update(patch)) close();
  };
  const row = [styles.row, { borderBottomColor: colors.separator }];
  const input = [styles.input, { color: colors.text, backgroundColor: colors.inputBackground }];
  const toggle = (key: keyof typeof toggles) => (
    <View key={key} style={row}>
      <Text style={styles.label}>{toggles[key]}</Text>
      <Switch accessibilityLabel={toggles[key]} value={prefs[key]} trackColor={{ true: colors.success }}
        onValueChange={value => { update({ [key]: value }); }} />
    </View>
  );
  const arrow = <Ionicons name="chevron-forward" size={16} color={colors.textTertiary} />;
  return (
    <>
      <Group title="TRAINING">
        <View style={row}>
          <Text style={styles.label}>Weight unit</Text>
          <View style={{ width: '45%' }}>
            <SegmentedControl<WeightUnit> options={[{ label: 'kg', value: 'kg' }, { label: 'lbs', value: 'lbs' }]}
              selectedValue={unit} onValueChange={onUnit} />
          </View>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Equipment" style={row} onPress={()=>setEquipmentOpen(true)}>
          <Text style={styles.label}>Equipment</Text>
          <Text numberOfLines={1} style={{color:colors.textSecondary,flexShrink:1}}>{prefs.equipment?.active??'Profiles & plates'}</Text>{arrow}
        </Pressable>
        {equipmentOpen&&<EquipmentSettings unit={unit} data={prefs.equipment??{active:null,gyms:[]}} save={equipment=>update({equipment})} close={()=>setEquipmentOpen(false)}/>}
        <Pressable accessibilityRole="button" accessibilityLabel="Default rest timer"  accessibilityValue={{ text: rest + ' seconds' }}
          style={row} onPress={() => { setSeconds(String(rest)); setSheet('rest'); }}>
          <Text style={styles.label}>Default rest timer</Text>
          <Text style={{ color: colors.textSecondary }}>{rest} sec</Text>{arrow}
        </Pressable>
        {toggle('showWarmups')}
        {prefs.showWarmups && toggle('rememberWarmups')}
        {toggle('autoRest')}
        {toggle('timerSound')}
        {toggle('timerVibration')}
      </Group>
      <Group title="NUTRITION">
        <Pressable accessibilityRole="button" accessibilityLabel="Daily macro targets"
          accessibilityHint={targets.calories + ' calories, ' + targets.protein + ' grams protein, ' + targets.carbs + ' grams carbs, ' + targets.fat + ' grams fat'}
          style={row} disabled={nutrition.loading}
          onPress={() => nutrition.error ? void nutrition.fetchTargets() : setSheet('nutrition')}>
          <View style={{ flex: 1, gap: 6, paddingVertical: 6 }}>
            <Text style={Typography.headline}>{nutrition.loading ? 'Loading…' : nutrition.error ? 'Retry loading targets' : targets.calories.toLocaleString() + ' kcal / day'}</Text>
            {!nutrition.loading && !nutrition.error && (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: Spacing.md, rowGap: Spacing.xs }}>
                {['Protein ' + targets.protein + ' g', 'Carbs ' + targets.carbs + ' g', 'Fat ' + targets.fat + ' g'].map(label => (
                  <Text key={label} style={[Typography.footnote, { color: colors.textSecondary }]}>{label}</Text>
                ))}
              </View>
            )}
          </View>{arrow}
        </Pressable>
      </Group>
      <Group title="BODY METRICS">
        {metrics.map((key, i) => {
          const number = prefs[key];
          const text = number === null ? 'Not set' : key === 'weeklyKg' && number === 0 ? 'Maintain' :
            (key === 'weeklyKg' && number > 0 ? '+' : '') + display(number) + ' ' + unit;
          return (
            <Pressable key={key} accessibilityRole="button" accessibilityLabel={labels[i]} accessibilityValue={{ text }}
              style={row} onPress={openBody}>
              <Text style={styles.label}>{labels[i]}</Text><Text style={{ color: colors.textSecondary }}>{text}</Text>{arrow}
            </Pressable>
          );
        })}
      </Group>
      <Group title="APP FEEDBACK">
        {toggle('haptics')}
        {toggle('completionSound')}
      </Group>

      <Modal visible={sheet !== null} animationType="slide" presentationStyle="pageSheet" onRequestClose={close}>
        <View style={{ flex: 1, backgroundColor: colors.background }}>
          {sheet === 'nutrition' ? (
            <MacroTargetsForm currentTargets={targets} saving={saving} onCancel={close} onSave={async next => {
              if (saving) return;
              setSaving(true);
              const saved = await nutrition.updateTargets(next);
              setSaving(false);
              if (saved) close();
              else Alert.alert('Couldn’t save targets', 'Please try again.');
            }} />
          ) : sheet && (
            <>
              <SheetHeader title={sheet === 'rest' ? 'Rest timer' : 'Body metrics'}
                left={{ label: 'Cancel', onPress: close }}
                right={{ label: 'Save', emphasis: true, disabled: sheet === 'rest' && !restDuration(seconds),
                  onPress: () => {
                    if (sheet === 'body') saveBody();
                    else if (restDuration(seconds)) void onRest(Number(seconds)).then(close);
                  } }} />
              <ScrollView keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets
                contentContainerStyle={{ padding: Spacing.lg, gap: Spacing.lg }}>
                {sheet === 'rest' ? (
                  <>
                    <Text style={Typography.headline}>Default rest between sets</Text>
                    <View style={styles.options}>
                      {presets.map(n => <Chip key={n} label={n + 's'} selected={Number(seconds) === n} onPress={() => setSeconds(String(n))} />)}
                    </View>
                    <View style={row}>
                      <Text style={styles.label}>Custom seconds</Text>
                      <TextInput accessibilityLabel="Custom seconds" style={input} value={seconds} onChangeText={setSeconds}
                        selectTextOnFocus keyboardType="number-pad" />
                    </View>
                    <Text style={[Typography.subhead, { color: restDuration(seconds) ? colors.textSecondary : colors.error }]}>
                      Enter 1–600 seconds. Workout and exercise rest times take priority over this default.
                    </Text>
                  </>
                ) : (
                  <>
                    {metrics.map((key, i) => (
                      <View key={key} style={{ gap: Spacing.md }}>
                        {i === 2 && <>
                          <Text style={Typography.headline}>Weekly goal</Text>
                          <SegmentedControl<'lose' | 'maintain' | 'gain'> selectedValue={direction}
                            options={[{ label: 'Lose', value: 'lose' }, { label: 'Maintain', value: 'maintain' }, { label: 'Gain', value: 'gain' }]}
                            onValueChange={value => { setGoalChanged(true); setDirection(value); }} />
                        </>}
                        {(i !== 2 || direction !== 'maintain') && <View style={row}>
                          <Text style={styles.label}>{labels[i]} ({unit})</Text>
                          <TextInput accessibilityLabel={labels[i]} value={values[i]} selectTextOnFocus keyboardType="decimal-pad"
                            placeholder="—" placeholderTextColor={colors.textTertiary} style={input}
                            onChangeText={v => setValues(prev => prev.map((old, j) => j === i ? v : old))} />
                        </View>}
                      </View>
                    ))}
                    <Text style={[Typography.subhead, { color: colors.textSecondary }]}>Clear a weight to remove it. Changing units keeps your logged weights intact.</Text>
                  </>
                )}
              </ScrollView>
            </>
          )}
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  heading: { ...Typography.footnote, fontWeight: '600', letterSpacing: 0.5, marginBottom: Spacing.sm, marginLeft: Spacing.lg },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 54, paddingVertical: 8, gap: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  label: { ...Typography.body, flex: 1 },
  input: { ...Typography.body, minHeight: 46, minWidth: 104, paddingHorizontal: 12, textAlign: 'right', borderRadius: Radius.medium },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
});
