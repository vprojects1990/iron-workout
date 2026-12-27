import { usePreference } from './Dashboard';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { haptics } from '@/utils/haptics';
import { useRef, useState, useMemo, useEffect } from 'react';
import { AppState, Pressable, View, ScrollView } from 'react-native';
import Storage from 'expo-sqlite/kv-store';
import { Text, useColors } from '@/components/Themed';
import { Typography } from '@/constants/Typography';
import { MUSCLE_LABELS } from '@/constants/Labels';
import { Chip } from '@/components/ui/Chip';
import type { InsightsData } from '@/hooks/useInsights';
import { checkInKey, muscleLoad } from '@/utils/muscleLoad';
import { Anatomy } from './Anatomy';

type Load = ReturnType<typeof muscleLoad>[number];
function Rating({ group, stamp }: { group: Load; stamp: string }) {
  const c = useColors();
  const key = 'muscle.check.' + group.id;
  const [score, setScore] = useState<number | null>(() => {
    try {
      const saved = JSON.parse(Storage.getItemSync(key) ?? 'null');
      return saved?.stamp === stamp ? saved.score : null;
    } catch {
      return null;
    }
  });
  const [error, setError] = useState(false);
  const [draft, setDraft] = useState<number | null>(score);
  const [width, setWidth] = useState(0);
  const select = (n: number) => setDraft(Math.max(0, Math.min(10, n)));
  const at = (x: number) => {
    if (width > 24) select(Math.round(((x - 12) * 10) / (width - 24)));
  };
  const gesture = Gesture.Race(
    Gesture.Pan()
      .runOnJS(true)
      .activeOffsetX([-5, 5])
      .failOffsetY([-12, 12])
      .onStart((e) => at(e.x))
      .onUpdate((e) => at(e.x)),
    Gesture.Tap()
      .runOnJS(true)
      .maxDistance(10)
      .onEnd((e) => at(e.x)),
  );
  function save(value: number | null) {
    try {
      Storage.setItemSync(key, JSON.stringify({ stamp, score: value }));
      setScore(value);
      setDraft(value);
      haptics.selection();
      setError(false);
    } catch {
      setError(true);
    }
  }
  const name = MUSCLE_LABELS[group.id];
  const note = { ...Typography.footnote, color: c.textSecondary };
  return (
    <View style={{ gap: 10 }}>
      <Text style={[Typography.headline, { fontSize: 18 }]}>Recovery today · {name}</Text>
      <Text style={note}>
        {draft === null
          ? 'Tap or drag to rate how recovered you feel.'
          : draft + '/10 · ' + (draft === score ? 'Saved today' : 'Unsaved rating')}
      </Text>
      <GestureDetector gesture={gesture}>
        <View
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel={name + ' recovery'}
          accessibilityValue={draft === null ? { text: 'Unrated' } : { min: 0, max: 10, now: draft }}
          accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
          onAccessibilityAction={(e) => select((draft ?? 5) + (e.nativeEvent.actionName === 'increment' ? 1 : -1))}
          onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
          style={{ height: 44, justifyContent: 'center', paddingHorizontal: 12 }}
        >
          <View style={{ height: 6, borderRadius: 3, backgroundColor: c.fillSecondary }}>
            {draft !== null && (
              <View style={{ width: `${draft * 10}%`, height: 6, borderRadius: 3, backgroundColor: c.tint }}>
                <View
                  style={{
                    position: 'absolute',
                    right: -12,
                    top: -9,
                    width: 24,
                    height: 24,
                    borderRadius: 12,
                    backgroundColor: c.tint,
                    borderColor: c.card,
                    borderWidth: 2,
                  }}
                />
              </View>
            )}
          </View>
        </View>
      </GestureDetector>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap' }}>
        <Text style={note}>0 · Exhausted</Text>
        <Text style={note}>10 · Fully recovered</Text>
      </View>
      {draft !== score && (
        <Pressable
          accessibilityRole="button"
          onPress={() => save(draft)}
          style={{ minHeight: 44, justifyContent: 'center' }}
        >
          <Text style={[Typography.headline, { color: c.tint }]}>Save rating</Text>
        </Pressable>
      )}
      {score !== null && (
        <Pressable
          accessibilityRole="button"
          onPress={() => save(null)}
          style={{ minHeight: 44, justifyContent: 'center' }}
        >
          <Text style={{ color: c.tint }}>Clear rating</Text>
        </Pressable>
      )}
      <Text style={note}>Your own assessment. This rating cannot confirm readiness to train.</Text>
      {error && <Text style={note}>Couldn’t save. Please try again.</Text>}
    </View>
  );
}

export function MuscleMap({ sessions, sets, exercises }: Pick<InsightsData, 'sessions' | 'sets' | 'exercises'>) {
  const c = useColors();
  const groups = useMemo(() => muscleLoad(sessions, sets, exercises), [sessions, sets, exercises]);
  const [selection, choose] = usePreference<string>('muscle', Object.keys(MUSCLE_LABELS), '');
  const group = groups.find((g) => g.id === selection) ?? groups[0]!;
  const strip = useRef<ScrollView>(null);
  const positions = useRef<Record<string, number>>({});
  const reveal = () =>
    strip.current?.scrollTo({ x: Math.max(0, (positions.current[group.id] ?? 0) - 8), animated: false });
  useEffect(() => {
    reveal();
  }, [group.id, groups]);
  const [today, setToday] = useState(() => new Date());
  useEffect(() => {
    const update = () => {
      const now = new Date();
      setToday((old) => (old.toDateString() === now.toDateString() ? old : now));
    };
    const timer = setInterval(update, 60000);
    const sub = AppState.addEventListener('change', update);
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, []);
  if (!groups[0]?.direct)
    return <Text style={{ color: c.textSecondary }}>Log a working set to see which muscles you trained.</Text>;
  const stamp = checkInKey(today, group.latest);
  const palette = [c.fillPrimary, '#F7A7AA', '#EE6067', '#BB1C39'];
  const peak = groups[0]!.direct || 1;
  const fills = Object.fromEntries(groups.map((g) => [g.id, palette[Math.ceil((3 * g.direct) / peak)]!]));
  const note = { ...Typography.footnote, color: c.textSecondary };
  const card = { backgroundColor: c.card, padding: 16, gap: 12, borderRadius: 16 };
  return (
    <>
      <View style={card}>
        <Text style={[Typography.headline, { fontSize: 18 }]}>Muscle volume</Text>
        <View style={{ flexDirection: 'row' }}>
          {['Front', 'Back'].map((label) => (
            <Text key={label} style={[note, { flex: 1, textAlign: 'center' }]}>
              {label}
            </Text>
          ))}
        </View>
        <Anatomy fills={fills} selected={group.id} choose={choose} />
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
          <Text style={note}>0 sets</Text>
          {palette.map((fill) => (
            <View key={fill} style={{ height: 10, width: 24, borderRadius: 3, backgroundColor: fill }} />
          ))}
          <Text style={note}>{groups[0]!.direct} sets</Text>
        </View>
        <ScrollView
          ref={strip}
          onContentSizeChange={reveal}
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 6 }}
        >
          {groups.map((g) => (
            <View
              key={g.id}
              onLayout={(event) => {
                positions.current[g.id] = event.nativeEvent.layout.x;
                if (g.id === group.id) reveal();
              }}
            >
              <Chip
                label={MUSCLE_LABELS[g.id] + ' · ' + g.direct}
                selected={g === group}
                onPress={() => choose(g.id)}
              />
            </View>
          ))}
        </ScrollView>
      </View>
      <View style={card}>
        <Text style={[Typography.headline, { fontSize: 18 }]}>{MUSCLE_LABELS[group.id]} · Working sets</Text>
        {[group.direct, group.assisting].map((count, i) => (
          <View key={i} style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
            <Text style={[note, { width: 72 }]}>{i ? 'Assisting' : 'Primary'}</Text>
            <View style={{ flex: 1, backgroundColor: c.fillSecondary, height: 9, borderRadius: 5 }}>
              <View
                style={{
                  height: 9,
                  borderRadius: 5,
                  width: `${(100 * count) / Math.max(1, group.direct, group.assisting)}%`,
                  backgroundColor: i ? c.textSecondary : c.tint,
                }}
              />
            </View>
            <Text style={Typography.headline}>{count}</Text>
          </View>
        ))}
        {group.latest ? (
          <View style={{ gap: 4 }}>
            <Text style={note}>
              Last workout ·{' '}
              {group.latest.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })} ·{' '}
              {group.recent} {group.recent === 1 ? 'set' : 'sets'}
            </Text>
            <Text style={note}>
              {group.rated
                ? group.hard + ' of ' + group.rated + ' rated sets had 0–1 reps left.'
                : 'Effort wasn’t logged for this workout.'}
            </Text>
          </View>
        ) : (
          <Text style={note}>No sets logged in this period.</Text>
        )}
      </View>
      <View style={card}>
        <Rating key={group.id + stamp} group={group} stamp={stamp} />
      </View>
    </>
  );
}
