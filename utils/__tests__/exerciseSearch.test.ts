import { indexExercises, matchesExercise, matchRank } from '../exerciseSearch';

const ex = (name: string, equipment = 'barbell', primaryMuscle = 'chest') => ({ name, equipment, primaryMuscle });

describe('matchesExercise', () => {
  it('matches words in any order', () => {
    expect(matchesExercise('press bench', ex('Bench Press'))).toBe(true);
    expect(matchesExercise('bench dumbbell', ex('Dumbbell Bench Press', 'dumbbell'))).toBe(true);
  });

  it('ignores case, hyphens and spaces', () => {
    expect(matchesExercise('pullup', ex('Pull-Up', 'bodyweight', 'back'))).toBe(true);
    expect(matchesExercise('PULL UP', ex('Pullup', 'bodyweight', 'back'))).toBe(true);
    expect(matchesExercise('push-up', ex('Push Up', 'bodyweight'))).toBe(true);
  });

  it('matches plurals either way', () => {
    expect(matchesExercise('rows', ex('Barbell Row', 'barbell', 'back'))).toBe(true);
    expect(matchesExercise('curl', ex('Hammer Curls', 'dumbbell', 'biceps'))).toBe(true);
    expect(matchesExercise('presses', ex('Bench Press'))).toBe(true);
  });

  it('understands gym short forms, by name or by equipment', () => {
    expect(matchesExercise('db bench', ex('Bench Press', 'dumbbell'))).toBe(true);
    expect(matchesExercise('db bench', ex('Bench Press', 'barbell'))).toBe(false);
    expect(matchesExercise('ohp', ex('Overhead Press', 'barbell', 'shoulders'))).toBe(true);
    expect(matchesExercise('rdl', ex('Romanian Deadlift', 'barbell', 'hamstrings'))).toBe(true);
    expect(matchesExercise('kb swing', ex('Kettlebell Swing', 'kettlebell', 'glutes'))).toBe(true);
  });

  it('still finds a custom exercise named with the short form itself', () => {
    expect(matchesExercise('ohp', ex('OHP (seated)', 'dumbbell', 'shoulders'))).toBe(true);
  });

  it('searches equipment and muscle too', () => {
    expect(matchesExercise('cable chest', ex('Crossover', 'cable', 'chest'))).toBe(true);
    expect(matchesExercise('back', ex('Pendlay Row', 'barbell', 'back'))).toBe(true);
  });

  it('needs every word to match, and matches everything when empty', () => {
    expect(matchesExercise('bench squat', ex('Bench Press'))).toBe(false);
    expect(matchesExercise('  ', ex('Bench Press'))).toBe(true);
  });
});

describe('matchRank', () => {
  it('puts names that start with the query first, then names containing it', () => {
    expect(matchRank('bench', 'Bench Press')).toBe(0);
    expect(matchRank('bench', 'Incline Bench Press')).toBe(1);
    expect(matchRank('db bench', 'Bench Press')).toBe(2);
  });
});

describe('odd input', () => {
  it('treats built-in object names as plain words', () => {
    expect(matchesExercise('constructor', ex('Odd Lift', 'constructor', 'toString'))).toBe(true);
    expect(matchesExercise('tostring', ex('Bench Press'))).toBe(false);
    expect(matchesExercise('__proto__', ex('Bench Press'))).toBe(false);
  });
});

describe('review cases', () => {
  const bank = [
    ex('T-Bar Row', 'barbell', 'back'),
    ex('Cable Crossover', 'cable', 'chest'),
    ex('Ab Wheel Rollout', 'bodyweight', 'core'),
    ex('Squeeze Press', 'dumbbell', 'chest'),
    ex('EZ Bar Curl', 'ez_bar', 'biceps'),
    ex('Romanian Deadlift', 'barbell', 'hamstrings'),
    ex('Dumbbell Fly', 'dumbbell', 'chest'),
    ex('Preacher Curl', 'ez_bar', 'biceps'),
    ex('Bench Press', 'barbell', 'chest'),
  ];
  const find = (q: string) => bank.filter(e => matchesExercise(q, e)).map(e => e.name);

  it('keeps one- and two-letter words to the start of a word', () => {
    expect(find('t-bar')).toEqual(['T-Bar Row']);
    expect(find('t bar')).toEqual(['T-Bar Row']);
    expect(find('ab')).toEqual(['Ab Wheel Rollout']);
    // EZ Bar Curl by name, Preacher Curl by its EZ-bar equipment; not "Squeeze"
    expect(find('ez')).toEqual(['EZ Bar Curl', 'Preacher Curl']);
  });

  it('finds core work by "abs", plural short forms and fly spellings', () => {
    expect(find('abs')).toEqual(['Ab Wheel Rollout']);
    expect(find('rdls')).toEqual(['Romanian Deadlift']);
    expect(find('flyes')).toEqual(['Dumbbell Fly']);
  });

  it('does not widen while a word is half typed', () => {
    expect(find('pres')).toEqual(['Squeeze Press', 'Bench Press']);
  });

  it('handles accents and other alphabets instead of matching everything', () => {
    expect(matchesExercise('développé', ex('Développé Couché'))).toBe(true);
    expect(matchesExercise('developpe', ex('Développé Couché'))).toBe(true);
    expect(find('تمرين')).toEqual([]);
    expect(matchesExercise('тяга', ex('Тяга штанги', 'barbell', 'back'))).toBe(true);
    expect(find('!!!')).toEqual([]);
  });

  it('ranks the exact name first and ignores hyphens when ranking', () => {
    expect(matchRank('bench press', 'Bench Press')).toBe(-1);
    expect(matchRank('pullup', 'Pull-Up')).toBe(-1);
    expect(matchRank('pull', 'Pull-Up')).toBe(0);
  });
});

it('keeps indexed search consistent with matching and ranking across edits', () => {
  const rows = [ex('Incline Bench Press'), ex('Bench Press'), ex('Développé', 'dumbbell'), ex('T-Bar Row', 'machine', 'back')];
  const search = indexExercises(rows);
  for (const query of ['bench press', 'bb chest', 'db', 'developpe', 'rows', '!', '']) {
    expect(search(query)).toEqual(rows.filter(row => matchesExercise(query, row))
      .sort((a, b) => matchRank(query, a.name) - matchRank(query, b.name)));
  }
});
