import { applyPreferences, defaultPreferences } from '../personalisation';
import * as Notifications from 'expo-notifications';
import {
  scheduleRestEnd,
  cancelRestEnd,
  installForegroundNotificationHandler,
  REST_NOTIFICATION_ID,
  __resetForTests,
} from '../restNotification';

jest.mock('@/utils/errorLog', () => ({ logError: jest.fn() }));

const N = Notifications as jest.Mocked<typeof Notifications>;
const NOW = 1_000_000;

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(Date, 'now').mockReturnValue(NOW);
  __resetForTests();
  N.getPermissionsAsync.mockResolvedValue({ granted: true, canAskAgain: true } as never);
});

describe('scheduleRestEnd', () => {
  it('replaces any earlier alert, then schedules one at the end time', async () => {
    await scheduleRestEnd(NOW + 90_000, NOW);
    expect(N.cancelScheduledNotificationAsync).toHaveBeenCalledWith(REST_NOTIFICATION_ID);
    expect(N.scheduleNotificationAsync).toHaveBeenCalledWith({
      identifier: REST_NOTIFICATION_ID,
      content: { title: 'Rest over', body: 'Time for your next set.', sound: true },
      trigger: { type: 'date', date: new Date(NOW + 90_000) },
    });
    const cancelOrder = N.cancelScheduledNotificationAsync.mock.invocationCallOrder[0];
    expect(cancelOrder).toBeLessThan(N.scheduleNotificationAsync.mock.invocationCallOrder[0]);
  });

  it('reschedules when the timer is adjusted (+15)', async () => {
    await scheduleRestEnd(NOW + 90_000, NOW);
    await scheduleRestEnd(NOW + 105_000, NOW);
    expect(N.scheduleNotificationAsync).toHaveBeenCalledTimes(2);
    expect(N.scheduleNotificationAsync.mock.calls[1][0].trigger).toEqual({ type: 'date', date: new Date(NOW + 105_000) });
  });

  it('does nothing for a timer about to end', async () => {
    await scheduleRestEnd(NOW + 500, NOW);
    expect(N.scheduleNotificationAsync).not.toHaveBeenCalled();
  });

  it('asks for permission once, and skips the alert if declined', async () => {
    N.getPermissionsAsync.mockResolvedValue({ granted: false, canAskAgain: true } as never);
    N.requestPermissionsAsync.mockResolvedValue({ granted: false, canAskAgain: false } as never);
    await scheduleRestEnd(NOW + 90_000, NOW);
    await scheduleRestEnd(NOW + 90_000, NOW);
    expect(N.requestPermissionsAsync).toHaveBeenCalledTimes(1);
    expect(N.scheduleNotificationAsync).not.toHaveBeenCalled();
  });

  it('never throws: failures go to the error log', async () => {
    const { logError } = jest.requireMock('@/utils/errorLog');
    N.scheduleNotificationAsync.mockRejectedValueOnce(new Error('denied'));
    await expect(scheduleRestEnd(NOW + 90_000, NOW)).resolves.toBeUndefined();
    expect(logError).toHaveBeenCalledWith('rest-notification', expect.any(Error));
  });
});

describe('cancelRestEnd', () => {
  it('cancels the scheduled alert and clears a delivered one', async () => {
    await cancelRestEnd();
    expect(N.cancelScheduledNotificationAsync).toHaveBeenCalledWith(REST_NOTIFICATION_ID);
    expect(N.dismissNotificationAsync).toHaveBeenCalledWith(REST_NOTIFICATION_ID);
    expect(N.scheduleNotificationAsync).not.toHaveBeenCalled();
  });

  it('runs after a pending schedule, so Skip right after a set wins', async () => {
    void scheduleRestEnd(NOW + 90_000, NOW);
    await cancelRestEnd();
    const lastCancel = Math.max(...N.cancelScheduledNotificationAsync.mock.invocationCallOrder);
    expect(lastCancel).toBeGreaterThan(N.scheduleNotificationAsync.mock.invocationCallOrder[0]);
  });
});

describe('after the permission prompt', () => {
  it('skips the alert if rest ended while the prompt was open', async () => {
    N.getPermissionsAsync.mockResolvedValue({ granted: false, canAskAgain: true } as never);
    N.requestPermissionsAsync.mockImplementation(async () => {
      (Date.now as jest.Mock).mockReturnValue(NOW + 120_000); // answered two minutes later
      return { granted: true, canAskAgain: true } as never;
    });
    await scheduleRestEnd(NOW + 90_000, NOW);
    expect(N.scheduleNotificationAsync).not.toHaveBeenCalled();
  });
});

describe('installForegroundNotificationHandler', () => {
  it('hides alerts while the app is open', async () => {
    installForegroundNotificationHandler();
    const handler = N.setNotificationHandler.mock.calls[0][0]!;
    await expect(handler.handleNotification({} as never)).resolves.toEqual({
      shouldShowBanner: false,
      shouldShowList: false,
      shouldPlaySound: false,
      shouldSetBadge: false,
    });
  });
});

afterAll(() => jest.restoreAllMocks());

it('schedules a silent lock-screen alert when timer sound is off', async () => {
  applyPreferences({ ...defaultPreferences, timerSound: false });
  try {
    await scheduleRestEnd(NOW + 75000, NOW);
    expect(N.scheduleNotificationAsync).toHaveBeenCalledWith(expect.objectContaining({
      content: expect.objectContaining({ sound: false }),
    }));
  } finally {
    applyPreferences(defaultPreferences);
  }
});
