import { db } from '@/db';

// Track all SQL statements executed during migration
const executedStatements: string[] = [];

// Override the mock to capture SQL
jest.mock('@/db', () => ({
  db: {
    run: jest.fn((query: any) => {
      // Drizzle sql tagged template produces an object with queryChunks or sql property
      const sqlStr = query?.queryChunks
        ? query.queryChunks.map((c: any) => (typeof c === 'string' ? c : c?.value ?? '')).join('')
        : String(query);
      executedStatements.push(sqlStr);
      return Promise.resolve();
    }),
    all: jest.fn(() => Promise.resolve([])),
    select: jest.fn(() => ({
      from: jest.fn(() => ({
        where: jest.fn(() => ({
          orderBy: jest.fn(() => []),
        })),
        orderBy: jest.fn(() => []),
      })),
    })),
    insert: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
  },
}));

describe('Meal Tracking Migrations', () => {
  beforeEach(() => {
    executedStatements.length = 0;
    (db.run as jest.Mock).mockClear();
  });

  it('should execute CREATE TABLE for meal_targets', async () => {
    const { runMigrations } = require('@/db/migrations');
    await runMigrations();

    const allSql = executedStatements.join(' ');
    expect(allSql).toContain('meal_targets');
    expect(allSql).toContain('CREATE TABLE IF NOT EXISTS');
  });

  it('should execute CREATE TABLE for meal_logs', async () => {
    const { runMigrations } = require('@/db/migrations');
    await runMigrations();

    const allSql = executedStatements.join(' ');
    expect(allSql).toContain('meal_logs');
  });

  it('should create an index on meal_logs date column', async () => {
    const { runMigrations } = require('@/db/migrations');
    await runMigrations();

    const allSql = executedStatements.join(' ');
    expect(allSql).toContain('idx_meal_logs_date');
    expect(allSql).toContain('meal_logs(date)');
  });

  it('should insert default meal targets', async () => {
    const { runMigrations } = require('@/db/migrations');
    await runMigrations();

    const allSql = executedStatements.join(' ');
    expect(allSql).toContain('INSERT OR IGNORE INTO meal_targets');
  });

  describe('effort and warm-up columns on set_logs', () => {
    it('adds both when missing, and neither when present', async () => {
      (db.all as jest.Mock).mockResolvedValue([{ name: 'id' }, { name: 'rest_seconds' }]);
      const { runMigrations } = require('@/db/migrations');
      await runMigrations();
      const all = executedStatements.join(' ');
      expect(all).toContain('ALTER TABLE set_logs ADD COLUMN rir INTEGER');
      expect(all).toContain('ALTER TABLE set_logs ADD COLUMN is_warmup INTEGER NOT NULL DEFAULT 0');
      executedStatements.length = 0;
      (db.all as jest.Mock).mockResolvedValue([{ name: 'rir' }, { name: 'is_warmup' }]);
      await runMigrations();
      expect(executedStatements.join(' ')).not.toContain('ALTER TABLE set_logs');
      (db.all as jest.Mock).mockResolvedValue([]);
    });

    it('creates new databases with both columns', async () => {
      const { runMigrations } = require('@/db/migrations');
      await runMigrations();
      const create = executedStatements.find(q => q.includes('CREATE TABLE IF NOT EXISTS set_logs'));
      expect(create).toContain('rir INTEGER');
      expect(create).toContain('is_warmup INTEGER NOT NULL DEFAULT 0');
    });
  });

  describe('exercise_swaps column', () => {
    it('adds it to workout_sessions when missing', async () => {
      (db.all as jest.Mock).mockResolvedValue([{ name: 'id' }, { name: 'duration_seconds' }]);
      const { runMigrations } = require('@/db/migrations');
      await runMigrations();
      expect(executedStatements.join(' ')).toContain('ALTER TABLE workout_sessions ADD COLUMN exercise_swaps TEXT');
    });

    it('leaves it alone when it already exists, so running twice is safe', async () => {
      (db.all as jest.Mock).mockResolvedValue([{ name: 'id' }, { name: 'exercise_swaps' }]);
      const { runMigrations } = require('@/db/migrations');
      await runMigrations();
      expect(executedStatements.join(' ')).not.toContain('ADD COLUMN exercise_swaps');
      (db.all as jest.Mock).mockResolvedValue([]);
    });

    it('creates new databases with the column', async () => {
      const { runMigrations } = require('@/db/migrations');
      await runMigrations();
      expect(executedStatements.find(q => q.includes('CREATE TABLE IF NOT EXISTS workout_sessions'))).toContain('exercise_swaps TEXT');
    });
  });
});
