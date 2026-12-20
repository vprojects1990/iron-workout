import { searchFoods, OFFLINE_NO_CACHE } from '../foodSearch';

const mockWhere = jest.fn();
const mockLimit = jest.fn();
jest.mock('@/db', () => ({
  db: {
    select: () => ({ from: () => ({ where: mockWhere }) }),
    insert: () => ({ values: () => ({ onConflictDoUpdate: jest.fn() }) }),
  },
}));
jest.mock('expo-constants', () => ({ expoConfig: { extra: { usdaApiKey: 'test' } } }));

const saved = { fdcId: 1, description: 'Rolled oats' };
const originalFetch = global.fetch;
const request = jest.fn();
const bad = { ok: false, status: 400 };
beforeEach(() => {
  jest.useFakeTimers();
  global.fetch = request;
  request.mockReset();
  mockWhere.mockReset().mockResolvedValueOnce([]).mockReturnValue({ orderBy: () => ({ limit: mockLimit }) });
  mockLimit.mockReset().mockResolvedValue([]);
});
afterEach(() => {
  global.fetch = originalFetch;
  jest.useRealTimers();
});

it('uses matching foods from other queries immediately on 400', async () => {
  request.mockResolvedValue(bad);
  mockLimit.mockResolvedValue([saved]);
  await expect(searchFoods('rolled')).resolves.toEqual({ items: [saved], fallback: true });
  expect(request).toHaveBeenCalledTimes(1);
});

it('uses stale exact matches without a second lookup', async () => {
  mockWhere.mockReset().mockResolvedValueOnce([{ fdcIds: '[1]', cachedAt: 0 }]).mockResolvedValueOnce([saved]);
  request.mockResolvedValue(bad);
  await expect(searchFoods('oats')).resolves.toEqual({ items: [saved], fallback: true });
  expect(mockLimit).not.toHaveBeenCalled();
});

it('retries a service failure once and returns live results', async () => {
  request.mockResolvedValueOnce({ ok: false, status: 503 })
    .mockResolvedValueOnce({ ok: true, json: async () => ({ foods: [{ ...saved, foodNutrients: [] }] }) });
  const result = searchFoods('oats');
  await jest.advanceTimersByTimeAsync(500);
  await expect(result).resolves.toMatchObject({ fallback: false, items: [saved] });
  expect(request).toHaveBeenCalledTimes(2);
});

it('stops after two network failures', async () => {
  request.mockRejectedValue(new TypeError());
  const check = expect(searchFoods('oats')).rejects.toThrow(OFFLINE_NO_CACHE);
  await jest.advanceTimersByTimeAsync(500);
  await check;
  expect(request).toHaveBeenCalledTimes(2);
});

it('does not retry a superseded search', async () => {
  const controller = new AbortController();
  request.mockResolvedValue({ ok: false, status: 502 });
  const check = expect(searchFoods('oats', controller.signal)).rejects.toThrow();
  await jest.advanceTimersByTimeAsync(100);
  controller.abort();
  await jest.advanceTimersByTimeAsync(500);
  await check;
  expect(request).toHaveBeenCalledTimes(1);
});
