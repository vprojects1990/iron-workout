import { fetchLastWorkingSetCount, fetchRecentDurations, fetchRecentExerciseIds } from '../queries';

jest.mock('@/db', () => {
  // Execute the actual Drizzle statements in an isolated SQLite database on Node 22+.
  const { DatabaseSync } = process.getBuiltinModule('node:sqlite') as typeof import('node:sqlite');
  const { drizzle } = require('drizzle-orm/expo-sqlite');
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(`
    CREATE TABLE workout_sessions(id TEXT, template_id TEXT, completed_at INTEGER, duration_seconds INTEGER);
    CREATE TABLE set_logs(session_id TEXT, exercise_id TEXT, is_warmup INTEGER);
    INSERT INTO workout_sessions VALUES ('a','t',10,600),('b','t',20,900),('c','t',NULL,2400);
    INSERT INTO set_logs VALUES ('a','row',0),('b','bench',0),('b','row',1),('b','curl',0),('c','press',0);
  `);
  return { db: drizzle({
    prepareSync(sql: string) {
      const stmt = sqlite.prepare(sql);
      stmt.setReturnArrays(true);
      return { executeForRawResultSync: (args: string[]) => ({ getAllSync: () => stmt.all(...args) }) };
    },
  }) };
});

it('returns unique recent exercises in reverse logging order, excluding unfinished sessions', () => {
  expect(fetchRecentExerciseIds(8)).toEqual(['curl', 'row', 'bench']);
  expect(fetchRecentExerciseIds(2)).toEqual(['curl', 'row']);
});
it('counts only working sets from the latest completed workout', () => {
  expect(fetchLastWorkingSetCount('t')).toBe(2);
  expect(fetchLastWorkingSetCount('new')).toBeNull();
});
it('limits durations to completed sessions, latest first', () => {
  expect(fetchRecentDurations('t', 2)).toEqual([900, 600]);
  expect(fetchRecentDurations('t', 1)).toEqual([900]);
});
