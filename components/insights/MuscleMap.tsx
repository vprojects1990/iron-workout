import { useState, useMemo, useEffect } from 'react';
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
  const [open, setOpen] = useState(false);
  function save(value: number | null) {
    try {
      Storage.setItemSync(key, JSON.stringify({ stamp, score: value }));
      setScore(value);
      setOpen(false);
      setError(false);
    } catch {
      setError(true);
    }
  }
  const name = MUSCLE_LABELS[group.id];
  const note = { ...Typography.footnote, color: c.textSecondary };
  return (
    <View style={{ gap: 8 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(!open)}
        style={{ minHeight: 48, justifyContent: 'center', gap: 4 }}
      >
        <Text style={Typography.headline}>Recovery today · {name}</Text>
        <Text style={[Typography.subhead, { color: c.tint }]}>
          {score === null ? 'Rate how recovered you feel' : score + '/10 · Your rating'} {open ? '⌃' : '›'}
        </Text>
      </Pressable>
      {open && (
        <>
          <Text style={note}>
            How recovered do these muscles feel? 0 means completely exhausted and 10 means fully recovered.
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 5 }}>
            {Array.from({ length: 11 }, (_, i) => (
              <Pressable
                key={i}
                accessibilityRole="button"
                accessibilityLabel={i + ' out of 10'}
                accessibilityState={{ selected: i === score }}
                style={{
                  minWidth: 44,
                  minHeight: 44,
                  borderRadius: 12,
                  backgroundColor: c.fillTertiary,
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderWidth: 1,
                  borderColor: score === i ? c.tint : 'transparent',
                }}
                onPress={() => save(i)}
              >
                <Text style={Typography.headline}>{i}</Text>
              </Pressable>
            ))}
          </View>
          {score !== null && (
            <Pressable
              accessibilityRole="button"
              style={{ minHeight: 44, justifyContent: 'center' }}
              onPress={() => save(null)}
            >
              <Text style={{ color: c.tint }}>Clear rating</Text>
            </Pressable>
          )}
          <Text style={note}>
            This is your perception of recovery. It cannot confirm readiness to train. It resets tomorrow or after
            another workout involving this muscle.
          </Text>
          {error && <Text style={note}>Couldn’t save. Please try again.</Text>}
        </>
      )}
    </View>
  );
}

export function MuscleMap({ sessions, sets, exercises }: Pick<InsightsData, 'sessions' | 'sets' | 'exercises'>) {
  const c = useColors();
  const groups = useMemo(() => muscleLoad(sessions, sets, exercises), [sessions, sets, exercises]);
  const [selection, choose] = useState('');
  const group = groups.find((g) => g.id === selection) ?? groups[0]!;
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
  if (!groups[0]?.direct) return null;
  const stamp = checkInKey(today, group.latest);
  const palette = [c.fillPrimary, '#F7A7AA', '#EE6067', '#BB1C39'];
  const peak = groups[0]!.direct || 1;
  const fills = Object.fromEntries(groups.map((g) => [g.id, palette[Math.ceil((3 * g.direct) / peak)]!]));
  const note = { ...Typography.footnote, color: c.textSecondary };
  return (
    <View style={{ backgroundColor: c.card, padding: 16, gap: 10, borderRadius: 16 }}>
      <Text style={Typography.headline}>Muscle volume</Text>
      <Text style={note}>
        Darker red means more primary working sets in this period. Tap a muscle for details.
      </Text>
      <Anatomy fills={fills} selected={group.id} choose={choose} />
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
        <Text style={note}>0 sets</Text>
        {palette.map((fill) => (
          <View key={fill} style={{ height: 10, width: 24, borderRadius: 3, backgroundColor: fill }} />
        ))}
        <Text style={note}>{groups[0]!.direct} sets</Text>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
        {groups.map((g) => (
          <Chip
            key={g.id}
            label={MUSCLE_LABELS[g.id] + ' · ' + g.direct}
            selected={g === group}
            onPress={() => choose(g.id)}
          />
        ))}
      </ScrollView>
      <Text style={Typography.headline}>
        {MUSCLE_LABELS[group.id]} · {group.direct} primary · {group.assisting} assisting
      </Text>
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
      <View style={{ height: 1, backgroundColor: c.separator }} />
      <Rating key={group.id + stamp} group={group} stamp={stamp} />
    </View>
  );
}
