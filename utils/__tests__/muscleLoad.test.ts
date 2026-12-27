import { muscleLoad, secondaryGroups, checkInKey } from '../muscleLoad';

const recent = new Date(2026, 11, 27, 9);
const old = new Date(2026, 11, 26, 9);
const sessions = [old, recent].map((completedAt, i) => ({
  id: String(i),
  completedAt,
  startedAt: completedAt,
  templateId: null,
  templateName: 'Upper',
  durationSeconds: 300,
}));
const exercises = new Map([
  [
    'bench',
    {
      id: 'bench',
      name: 'Bench',
      primaryMuscle: 'chest',
      secondary: secondaryGroups('["chest","triceps","triceps","shoulders"]'),
    },
  ],
]);

test('separates direct and assisting work and only reports rated effort from the latest workout', () => {
  const sets = [0, null, 3, 1].map((rir, i) => ({
    exerciseId: 'bench',
    sessionId: i === 0 ? '0' : '1',
    weight: 50,
    reps: 6,
    setNumber: i + 1,
    restSeconds: null,
    rir,
  }));
  for (const rows of [sets, [...sets].reverse()]) {
    const groups = muscleLoad(sessions, rows, exercises);
    expect(groups[0]).toMatchObject({ id: 'chest', direct: 4, assisting: 0, recent: 3, rated: 2, hard: 1 });
    expect(groups.find((g) => g.id === 'triceps')).toMatchObject({ direct: 0, assisting: 4, latest: recent });
  }
  expect(muscleLoad(sessions.slice(0, 1), sets, exercises)[0]).toMatchObject({ direct: 1, latest: old });
  expect(secondaryGroups('invalid')).toEqual([]);
});
test('check-in survives range changes but expires on a new day or a new exposure today', () => {
  expect(checkInKey(recent, old)).toBe(checkInKey(recent, null));
  expect(checkInKey(recent, recent)).not.toBe(checkInKey(recent, old));
  expect(checkInKey(recent, null)).not.toBe(checkInKey(old, null));
});
