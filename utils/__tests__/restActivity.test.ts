jest.mock('@/modules/rest-activity', () => ({ RestActivityNativeModule: null }));
jest.mock('@/utils/errorLog', () => ({ logError: jest.fn() }));

import { syncRestActivity, onAppActive, __resetForTests, type RestActivityInfo } from '../restActivity';
import { logError } from '@/utils/errorLog';

const NOW = 1_000_000;
const info: RestActivityInfo = { next: 'Next: Squat, set 3 of 4', lastTime: 'Last time 80 kg × 8', overText: 'Time for set 3' };
const target = (endsAtMs: number, i = info) => ({ startedAtMs: NOW, endsAtMs, info: i });

function fakeNative(supported = true) {
  return {
    isSupported: jest.fn(() => supported),
    start: jest.fn(async () => {}),
    update: jest.fn(async () => {}),
    end: jest.fn(async () => {}),
  };
}

describe('syncRestActivity', () => {
  let native: ReturnType<typeof fakeNative>;
  beforeEach(() => {
    native = fakeNative();
    __resetForTests(native);
    jest.clearAllMocks();
  });

  it('starts an activity when a rest begins', async () => {
    await syncRestActivity(target(NOW + 90_000), { now: NOW });
    expect(native.start).toHaveBeenCalledWith({
      startedAtMs: NOW,
      endsAtMs: NOW + 90_000,
      next: info.next,
      lastTime: info.lastTime,
      overText: info.overText,
    });
  });

  it('updates the same rest on +15 / −15 instead of starting again', async () => {
    await syncRestActivity(target(NOW + 90_000), { now: NOW });
    await syncRestActivity(target(NOW + 105_000), { now: NOW });
    await syncRestActivity(target(NOW + 105_000), { now: NOW }); // unchanged: no call
    expect(native.start).toHaveBeenCalledTimes(1);
    expect(native.update).toHaveBeenCalledTimes(1);
    expect(native.update).toHaveBeenCalledWith(NOW, NOW + 105_000);
  });

  it('starts afresh for the next rest', async () => {
    await syncRestActivity(target(NOW + 90_000), { now: NOW });
    await syncRestActivity(target(NOW + 90_000, { ...info, next: 'Next: Squat, set 4 of 4' }), { now: NOW });
    expect(native.start).toHaveBeenCalledTimes(2);
  });

  it('ends it on Skip, the next set, finish or discard (no rest)', async () => {
    await syncRestActivity(target(NOW + 90_000), { now: NOW });
    await syncRestActivity(null, { now: NOW });
    expect(native.end).toHaveBeenCalledTimes(1);
  });

  it('ends it once the end time has passed', async () => {
    await syncRestActivity(target(NOW + 90_000), { now: NOW });
    await syncRestActivity(target(NOW + 500), { now: NOW }); // −15 near the end: still running
    expect(native.end).not.toHaveBeenCalled();
    await syncRestActivity(target(NOW - 1), { now: NOW });
    expect(native.end).toHaveBeenCalledTimes(1);
  });

  it('keeps "Rest over" showing when rest runs out in the background, and ends it on return', async () => {
    await syncRestActivity(target(NOW + 90_000), { now: NOW });
    await syncRestActivity(null, { now: NOW + 90_000, inBackground: true });
    expect(native.end).not.toHaveBeenCalled();
    await onAppActive();
    expect(native.end).toHaveBeenCalledTimes(1);
    await onAppActive(); // nothing left to end
    expect(native.end).toHaveBeenCalledTimes(1);
  });

  it('retries a failed end on the next sync', async () => {
    native.end.mockRejectedValueOnce(new Error('busy'));
    await syncRestActivity(null, { now: NOW });
    await syncRestActivity(null, { now: NOW });
    expect(native.end).toHaveBeenCalledTimes(2);
  });

  it('clears one left from before the app was closed, once per launch', async () => {
    await syncRestActivity(null, { now: NOW });
    await syncRestActivity(null, { now: NOW });
    expect(native.end).toHaveBeenCalledTimes(1);
  });

  it('does nothing when Live Activities are turned off', async () => {
    native = fakeNative(false);
    __resetForTests(native);
    await syncRestActivity(target(NOW + 90_000), { now: NOW });
    expect(native.start).not.toHaveBeenCalled();
  });

  it('does nothing without the native module (Expo Go, tests)', async () => {
    __resetForTests(null);
    await expect(syncRestActivity(target(NOW + 90_000), { now: NOW })).resolves.toBeUndefined();
  });

  it('runs calls in order when they come quickly', async () => {
    const order: string[] = [];
    native.start.mockImplementation(async () => {
      await new Promise(r => setTimeout(r, 5));
      order.push('start');
    });
    native.end.mockImplementation(async () => {
      order.push('end');
    });
    void syncRestActivity(target(NOW + 90_000), { now: NOW });
    await syncRestActivity(null, { now: NOW });
    expect(order).toEqual(['start', 'end']);
  });

  it('logs a failed start and starts again on the next sync', async () => {
    native.start.mockRejectedValueOnce(new Error('denied'));
    await syncRestActivity(target(NOW + 90_000), { now: NOW });
    expect(logError).toHaveBeenCalledWith('rest-activity', expect.any(Error));
    await syncRestActivity(target(NOW + 95_000), { now: NOW });
    expect(native.start).toHaveBeenCalledTimes(2);
  });
});
