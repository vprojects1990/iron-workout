import {
  bodyPartOf,
  consistency,
  formatRest,
  formatTonnage,
  groupByWorkoutDay,
  splitDayOptions,
  inRange,
  MAX_WEEKS,
  MAX_WORKOUT_DAYS,
  plannedPerWeek,
  progressionByBodyPart,
  rangeStart,
  rest,
  spokenRest,
  volume,
  workoutTime,
  type InsightExercise,
  type InsightSession,
  type InsightSet,
} from '../insights';

// Thu 3 Dec 2026, so this week starts Mon 30 Nov
const NOW = new Date(2026, 11, 3, 12);
const day = (m: number, d: number, h = 18) => new Date(2026, m, d, h);
const session = (id: string, name: string, completedAt: Date, minutes: number | null = 55): InsightSession => ({
  id,
  templateId: null,
  templateName: name,
  startedAt: new Date(completedAt.getTime() - (minutes ?? 60) * 60_000),
  completedAt,
  durationSeconds: minutes === null ? null : minutes * 60,
});
const set = (sessionId: string, exerciseId: string, setNumber: number, weight: number, reps: number, rest: number | null = 120): InsightSet => ({
  sessionId,
  exerciseId,
  setNumber,
  weight,
  reps,
  restSeconds: rest,
});

describe('ranges', () => {
  it('4W and 12W start on a Monday, counting this week', () => {
    expect(rangeStart('4w', NOW, [])).toEqual(new Date(2026, 10, 9));
    expect(rangeStart('12w', NOW, [])).toEqual(new Date(2026, 8, 14));
  });

  it('All starts at the first workout’s week', () => {
    expect(rangeStart('all', NOW, [session('a', 'Upper', day(5, 3))])).toEqual(new Date(2026, 5, 1));
  });

  it('keeps sessions completed from the start up to now, leaving out future-dated imports', () => {
    const s = [session('old', 'Upper', day(9, 1)), session('new', 'Upper', day(11, 1)), session('future', 'Upper', new Date(9999, 0, 1))];
    expect(inRange(s, rangeStart('4w', NOW, s), NOW).map(x => x.id)).toEqual(['new']);
  });

  it('skips a corrupt date when finding the first workout, and starts All at this week with none', () => {
    const corrupt = session('bad', 'Upper', new Date(NaN));
    expect(rangeStart('all', NOW, [corrupt, session('a', 'Upper', day(5, 3))])).toEqual(new Date(2026, 5, 1));
    expect(rangeStart('all', NOW, [])).toEqual(new Date(2026, 10, 30));
  });
});

describe('splitDayOptions', () => {
  it('gives pills only to the workouts in the configured split, not old or imported names', () => {
    const templates = [
      { name: 'Monday - Upper A', splitId: 's1' },
      { name: 'Tuesday - Lower A', splitId: 's1' },
      { name: 'Thursday - Upper B', splitId: 's1' },
      { name: 'Friday - Lower B', splitId: 's1' },
      { name: 'Quick Arms', splitId: null },
    ];
    const options = splitDayOptions(
      [
        session('1', 'Monday - Upper A', day(10, 23)),
        session('2', 'Tuesday - Lower A', day(10, 24)),
        session('3', 'Thursday - Upper B', day(10, 26)),
        session('4', 'Monday - Upper', day(10, 16)),
        session('5', 'Afternoon Workout', day(10, 18)),
        session('6', 'Quick Arms', day(10, 19)),
      ],
      templates
    );
    expect(options.map(o => o.label)).toEqual(['Upper A', 'Lower A', 'Upper B']);
  });

  it('labels a pill with the template’s spelling', () => {
    const options = splitDayOptions(
      [session('1', 'monday - upper a', day(10, 23))],
      [{ name: 'Monday - Upper A', splitId: 's1' }]
    );
    expect(options).toEqual([{ key: 'upper a', label: 'Upper A' }]);
  });

  it('gives no pills without a split, or for a split day not logged in the range', () => {
    expect(splitDayOptions([session('1', 'Quick Arms', day(10, 23))], [{ name: 'Quick Arms', splitId: null }])).toEqual([]);
    expect(splitDayOptions([], [{ name: 'Monday - Upper A', splitId: 's1' }])).toEqual([]);
    // A blank split day name has no key, so it never collects unnamed sessions into a pill
    expect(splitDayOptions([session('1', '   ', day(10, 23))], [{ name: '   ', splitId: 's1' }])).toEqual([]);
  });
});

describe('groupByWorkoutDay', () => {
  it('groups by workout name without weekday, in weekday order', () => {
    const groups = groupByWorkoutDay([
      session('1', 'Thursday - Upper B', day(10, 26)),
      session('2', 'Monday - Upper', day(10, 23)),
      session('3', 'Tuesday - Lower', day(10, 24)),
      session('4', 'Monday - Upper', day(10, 30)),
    ]);
    expect(groups.map(g => [g.label, g.sessions.length])).toEqual([
      ['Upper', 2],
      ['Lower', 1],
      ['Upper B', 1],
    ]);
  });
});

describe('workoutTime', () => {
  it('averages per workout day and overall, leaving out workouts over 3 hours or with no time', () => {
    const t = workoutTime([
      session('1', 'Monday - Upper', day(10, 23), 50),
      session('2', 'Monday - Upper', day(10, 30), 56),
      session('3', 'Tuesday - Lower', day(10, 24), 57),
      session('4', 'Tuesday - Lower', day(11, 1), 200),
      session('5', 'Tuesday - Lower', day(10, 17), null),
      session('6', 'Tuesday - Lower', day(10, 10), 0.4), // 24 seconds: started by mistake
    ]);
    expect(t.byDay.map(d => [d.label, d.value])).toEqual([
      ['Upper', 53],
      ['Lower', 57],
    ]);
    expect(t.averageMinutes).toBe(54);
    expect(t.excluded).toBe(1);
  });

  it('has no average without workouts', () => {
    expect(workoutTime([]).averageMinutes).toBeNull();
  });
});

describe('volume', () => {
  it('averages sets and kg per workout day; workouts without sets are skipped', () => {
    const sessions = [session('a', 'Upper', day(10, 23)), session('b', 'Upper', day(10, 30)), session('c', 'Upper', day(11, 1))];
    const sets = [set('a', 'bench', 1, 80, 8), set('a', 'bench', 2, 80, 8), set('b', 'bench', 1, 80, 8), set('b', 'bench', 2, 80, 8), set('b', 'bench', 3, 80, 8), set('b', 'bench', 4, 80, 8)];
    const v = volume(sessions, sets);
    expect(v.byDay).toEqual([{ key: 'upper', label: 'Upper', value: 3, exercises: 1, count: 2 }]);
    expect(v.averageSets).toBe(3);
    expect(v.averageExercises).toBe(1);
    expect(v.averageTonnageKg).toBe(1920);
  });

  it('averages distinct exercises per workout, to one decimal', () => {
    const v = volume(
      [session('a', 'Upper', day(10, 23)), session('b', 'Upper', day(10, 30)), session('c', 'Lower', day(10, 31))],
      [set('a', 'bench', 1, 80, 8), set('a', 'row', 1, 60, 8), set('b', 'bench', 1, 80, 8), set('c', 'squat', 1, 100, 6)]
    );
    expect(v.byDay.map(d => [d.label, d.exercises])).toEqual([['Upper', 2], ['Lower', 1]]);
    expect(v.averageExercises).toBe(1.3);
  });
});

describe('rest', () => {
  it('averages the planned rest per workout day, ignoring sets without one', () => {
    const r = rest(
      [session('a', 'Upper', day(10, 23)), session('b', 'Lower', day(10, 24))],
      [set('a', 'x', 1, 50, 8, 120), set('a', 'x', 2, 50, 8, null), set('b', 'y', 1, 50, 8, 150), set('b', 'y', 2, 50, 8, 150)]
    );
    expect(r.byDay.map(d => [d.label, d.value])).toEqual([
      ['Upper', 120],
      ['Lower', 150],
    ]);
    expect(r.averageSeconds).toBe(140);
    expect(formatRest(135)).toBe('2:15');
  });
});

describe('consistency', () => {
  const plan = plannedPerWeek([{ dayOfWeek: 0 }, { dayOfWeek: 1 }, { dayOfWeek: 3 }, { dayOfWeek: 4 }, { dayOfWeek: null }]);

  it('counts scheduled weekdays as the plan', () => {
    expect(plan).toBe(4);
    expect(plannedPerWeek([{ dayOfWeek: null }])).toBeNull();
  });

  it('uses the latest workout’s split when several are scheduled, or none if that can’t be told', () => {
    const templates = [
      { id: 'ppl-1', splitId: 'ppl', dayOfWeek: 0 },
      { id: 'ppl-2', splitId: 'ppl', dayOfWeek: 2 },
      { id: 'ppl-3', splitId: 'ppl', dayOfWeek: 4 },
      { id: 'ul-1', splitId: 'ul', dayOfWeek: 0 },
      { id: 'ul-2', splitId: 'ul', dayOfWeek: 1 },
    ];
    expect(plannedPerWeek(templates, 'ul-2')).toBe(2);
    expect(plannedPerWeek(templates, 'ppl-1')).toBe(3);
    expect(plannedPerWeek(templates, null)).toBeNull();
  });

  it('counts workouts per week, marks this week, and keeps a streak of weeks on plan', () => {
    const weekOf = (m: number, d: number) => [0, 1, 3, 4].map(i => session(`${m}-${d}-${i}`, 'X', new Date(2026, m, d + i, 18)));
    const sessions = [
      ...weekOf(10, 9).slice(0, 2), // 2 of 4
      ...weekOf(10, 16), // 4
      ...weekOf(10, 23), // 4
      session('now1', 'X', day(11, 1)), // this week, 2 so far
      session('now2', 'X', day(11, 2)),
    ];
    const c = consistency(sessions, rangeStart('4w', NOW, sessions), NOW, plan);
    expect(c.weeks.map(w => [w.count, w.inProgress])).toEqual([
      [2, false],
      [4, false],
      [4, false],
      [2, true],
    ]);
    expect(c.streak).toBe(2);
    expect(c.perWeek).toBe(3.3);
  });

  it('counts the streak over all history, not just the range', () => {
    // Four full weeks on plan before this week, then two more last month: 4W shows 3 finished weeks
    const sessions = [9, 16, 23, 2].flatMap((d, wi) => {
      const month = wi === 3 ? 10 : 10;
      const base = wi === 3 ? new Date(2026, 10, 2) : new Date(2026, month, d);
      return [0, 1, 3, 4].map(i => session(`w${wi}-${i}`, 'X', new Date(base.getFullYear(), base.getMonth(), base.getDate() + i, 18)));
    });
    const c = consistency(sessions, rangeStart('4w', NOW, sessions), NOW, 4);
    expect(c.weeks).toHaveLength(4);
    expect(c.streak).toBe(4);
  });

  it('doesn’t count or draw weeks before the first workout', () => {
    const sessions = [session('a', 'X', day(10, 24)), session('b', 'X', day(10, 26))];
    const c = consistency(sessions, rangeStart('12w', NOW, sessions), NOW, null);
    expect(c.perWeek).toBe(2);
    // 12W, but the chart starts at the first workout's week: 23 Nov and this week
    expect(c.weeks.map(w => w.start.getDate())).toEqual([23, 30]);
  });

  it('never draws more than 10 years of weeks, whatever date a backup holds', () => {
    const corrupt = session('x', 'X', new Date(1900, 0, 1));
    expect(consistency([corrupt], rangeStart('all', NOW, [corrupt]), NOW, null).weeks.length).toBeLessThanOrEqual(MAX_WEEKS);
  });

  it('extends the streak once this week meets the plan, and has none without a plan', () => {
    const sessions = [0, 1, 2].map(i => session(`s${i}`, 'X', new Date(2026, 11, 1 + i, 9)));
    expect(consistency(sessions, rangeStart('4w', NOW, sessions), NOW, 3).streak).toBe(1);
    expect(consistency(sessions, rangeStart('4w', NOW, sessions), NOW, null).streak).toBe(0);
  });
});

describe('body parts', () => {
  it('groups muscles into body parts', () => {
    expect(['quads', 'hamstrings', 'biceps', 'chest', 'mystery'].map(bodyPartOf)).toEqual(['legs', 'legs', 'arms', 'chest', 'other']);
  });
});

describe('progressionByBodyPart', () => {
  const exercises = new Map<string, InsightExercise>([
    ['press', { id: 'press', name: 'Leg Press', primaryMuscle: 'quads' }],
    ['curl', { id: 'curl', name: 'Seated Leg Curl', primaryMuscle: 'hamstrings' }],
    ['row', { id: 'row', name: 'Barbell Row', primaryMuscle: 'back' }],
  ]);
  const sessions = [
    session('old', 'Tuesday - Lower', day(8, 1)), // before 4W: the baseline
    session('l1', 'Tuesday - Lower', day(10, 17)),
    session('l2', 'Tuesday - Lower', day(10, 24)),
    session('u1', 'Monday - Upper', day(10, 23)),
  ];
  const sets = [
    set('old', 'press', 1, 100, 8),
    set('l1', 'press', 1, 105, 6), // heavier: progressed (reps reset)
    set('l2', 'press', 1, 105, 7), // more reps: progressed
    set('old', 'curl', 1, 52, 7),
    set('l1', 'curl', 1, 52, 7), // held
    set('l2', 'curl', 1, 50, 8), // lighter once: held, not a stall
    set('u1', 'row', 1, 70, 8), // first time: no comparison
  ];
  const start = rangeStart('4w', NOW, sessions);

  it('counts each lift by its latest verdict, comparing with its previous session, from before the range too', () => {
    const parts = progressionByBodyPart(sessions, sets, exercises, start);
    // Leg Press: l2 more reps (progressed). Leg Curl: l2 lighter once (held, not a stall). Row: one session, no verdict
    expect(parts.map(p => [p.label, p.progressed, p.held, p.stalled, p.total])).toEqual([['Legs', 1, 1, 0, 2]]);
    const press = parts[0]!.lifts.find(l => l.exerciseId === 'press');
    expect(press).toMatchObject({ weight: 105, reps: 7, verdict: 'progressed' });
  });

  it('compares with the same workout day, so a heavy day and a light day don’t look like ups and downs', () => {
    const ex = new Map<string, InsightExercise>([['squat', { id: 'squat', name: 'Squat', primaryMuscle: 'quads' }]]);
    const s2 = [
      session('a1', 'Tuesday - Lower', day(10, 10)),
      session('b1', 'Friday - Lower B', day(10, 13)),
      session('a2', 'Tuesday - Lower', day(10, 17)),
      session('b2', 'Friday - Lower B', day(10, 20)),
    ];
    const sets2 = [set('a1', 'squat', 1, 120, 6), set('b1', 'squat', 1, 90, 10), set('a2', 'squat', 1, 120, 7), set('b2', 'squat', 1, 90, 11)];
    // Latest is b2 against b1 (more reps), not against the heavy Lower day
    expect(progressionByBodyPart(s2, sets2, ex, rangeStart('4w', NOW, s2))[0]).toMatchObject({ progressed: 1, stalled: 0, total: 1 });
  });

  it('a lift’s first session on a new workout day falls back to its last session, and lighter there is held', () => {
    const ex = new Map<string, InsightExercise>([['squat', { id: 'squat', name: 'Squat', primaryMuscle: 'quads' }]]);
    const s2 = [session('a1', 'Tuesday - Lower', day(10, 17)), session('a2', 'Tuesday - Lower', day(10, 24)), session('b1', 'Friday - Lower B', day(10, 27))];
    const sets2 = [set('a1', 'squat', 1, 120, 6), set('a2', 'squat', 1, 120, 7), set('b1', 'squat', 1, 90, 10)];
    const parts = progressionByBodyPart(s2, sets2, ex, rangeStart('4w', NOW, s2));
    // The lighter Lower B session isn't a stall
    expect(parts[0]!.lifts[0]).toMatchObject({ verdict: 'held', weight: 90 });
  });

  it('calls a lift stalled after three sessions at one weight without more reps, and ready-to-add as progress', () => {
    const ex = new Map<string, InsightExercise>([['row', { id: 'row', name: 'Row', primaryMuscle: 'back' }]]);
    const s3 = [session('r1', 'Upper', day(10, 10)), session('r2', 'Upper', day(10, 17)), session('r3', 'Upper', day(10, 24))];
    const flat = [set('r1', 'row', 1, 60, 8), set('r2', 'row', 1, 60, 8), set('r3', 'row', 1, 60, 8)];
    expect(progressionByBodyPart(s3, flat, ex, rangeStart('4w', NOW, s3))[0]).toMatchObject({ stalled: 1 });
    // Same reps, but at the top of the workout's range: ready to add weight
    const top = [set('r1', 'row', 1, 60, 12), set('r2', 'row', 1, 60, 12), set('r3', 'row', 1, 60, 12)];
    expect(progressionByBodyPart(s3, top, ex, rangeStart('4w', NOW, s3), null, () => 12)[0]).toMatchObject({ progressed: 1 });
  });

  it('leaves out warm-ups (they never reach it) and counts an easier rating as progress', () => {
    const ex = new Map<string, InsightExercise>([['row', { id: 'row', name: 'Row', primaryMuscle: 'back' }]]);
    const s2 = [session('e1', 'Upper', day(10, 17)), session('e2', 'Upper', day(10, 24))];
    const sets2 = [{ ...set('e1', 'row', 1, 60, 8), rir: 0 }, { ...set('e2', 'row', 1, 60, 8), rir: 2 }];
    expect(progressionByBodyPart(s2, sets2, ex, rangeStart('4w', NOW, s2))[0]).toMatchObject({ progressed: 1 });
  });

  it('limits to one workout day, including unnamed workouts under "other"', () => {
    expect(progressionByBodyPart(sessions, sets, exercises, start, 'upper')).toEqual([]);
    expect(progressionByBodyPart(sessions, sets, exercises, start, 'lower')[0]!.total).toBe(2);
    const ex = new Map<string, InsightExercise>([['row', { id: 'row', name: 'Row', primaryMuscle: 'back' }]]);
    const blank = [session('x1', '', day(10, 17)), session('x2', '', day(10, 24))];
    const blankSets = [set('x1', 'row', 1, 60, 6), set('x2', 'row', 1, 60, 8)];
    expect(groupByWorkoutDay(blank)[0]!.key).toBe('other');
    expect(progressionByBodyPart(blank, blankSets, ex, rangeStart('4w', NOW, blank), 'other')[0]!.progressed).toBe(1);
  });

  it('stays fast with thousands of differently named workouts', () => {
    const ex = new Map<string, InsightExercise>([['row', { id: 'row', name: 'Row', primaryMuscle: 'back' }]]);
    const many = Array.from({ length: 20_000 }, (_, i) => session(`m${i}`, `Workout ${i}`, new Date(2026, 10, 1, 0, i)));
    const manySets = many.map(m => set(m.id, 'row', 1, 60, 8));
    const t = Date.now();
    progressionByBodyPart(many, manySets, ex, new Date(2026, 0, 1));
    expect(Date.now() - t).toBeLessThan(2000);
    expect(groupByWorkoutDay(many)).toHaveLength(MAX_WORKOUT_DAYS);
  });
});

describe('formatting', () => {
  it('shows tonnes in kg and thousands of pounds in lbs, plain under a thousand, nothing for zero', () => {
    expect(formatTonnage(4200, 'kg')).toBe('4.2 t');
    expect(formatTonnage(4200, 'lbs')).toBe('9.3k lb');
    expect(formatTonnage(620, 'kg')).toBe('620 kg');
    expect(formatTonnage(0, 'kg')).toBe('');
  });

  it('says rest in words for VoiceOver', () => {
    expect(spokenRest(90)).toBe('1 minute 30 seconds');
    expect(spokenRest(120)).toBe('2 minutes');
    expect(spokenRest(119.6)).toBe('2 minutes');
  });

  it('rounds rest before splitting it, so never "1:60"', () => {
    expect(formatRest(119.6)).toBe('2:00');
    expect(formatRest(0)).toBe('0:00');
  });

  it('shows lbs under a thousand in pounds', () => {
    expect(formatTonnage(400, 'lbs')).toBe('882 lb');
  });
});
