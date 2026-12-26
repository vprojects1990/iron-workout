import { getPreferences } from './personalisation';
import * as Notifications from 'expo-notifications';
import { logError } from '@/utils/errorLog';

/**
 * The "rest over" alert for when the phone is locked or the app is in the background.
 *
 * Local notification only (no push, no server). One fixed identifier: scheduling replaces the
 * previous alert, and cancelling also works for an alert scheduled before the app was closed.
 * Operations run one after another so a quick +15 / Skip can't race a schedule.
 */

export const REST_NOTIFICATION_ID = 'rest-end';

let queue: Promise<void> = Promise.resolve();
let askedThisLaunch = false;

function enqueue(source: string, op: () => Promise<void>): Promise<void> {
  queue = queue.then(op).catch(e => logError(source, e));
  return queue;
}

/** Ask once (the first time a rest timer starts). Declining just means no alert; the in-app timer still works. */
async function ensurePermission(): Promise<boolean> {
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  if (!current.canAskAgain || askedThisLaunch) return false;
  askedThisLaunch = true;
  const asked = await Notifications.requestPermissionsAsync({
    ios: { allowAlert: true, allowSound: true, allowBadge: false },
  });
  return asked.granted;
}

async function clear(): Promise<void> {
  await Notifications.cancelScheduledNotificationAsync(REST_NOTIFICATION_ID);
  // Also remove one already shown (lock screen / Notification Centre) once you're back
  await Notifications.dismissNotificationAsync(REST_NOTIFICATION_ID);
}

/** Alert at `endTimeMs` (epoch ms). Replaces any earlier rest alert. */
export function scheduleRestEnd(endTimeMs: number, now = Date.now()): Promise<void> {
  return enqueue('rest-notification', async () => {
    await clear();
    if (endTimeMs - now < 1000) return;
    if (!(await ensurePermission())) return;
    // The first permission prompt can be answered after rest has already ended
    if (endTimeMs - Date.now() < 1000) return;
    await Notifications.scheduleNotificationAsync({
      identifier: REST_NOTIFICATION_ID,
      content: { title: 'Rest over', body: 'Time for your next set.', sound: getPreferences().timerSound },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(endTimeMs) },
    });
  });
}

/** Cancel the rest alert (skipped, finished, abandoned, or rest ended in the app). */
export function cancelRestEnd(): Promise<void> {
  return enqueue('rest-notification', clear);
}

/**
 * While the app is open the in-app sound and haptic already mark the end of rest, so a
 * notification arriving in the foreground shows nothing.
 */
export function installForegroundNotificationHandler(): void {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: false,
      shouldShowList: false,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
  });
}

/** Test-only. */
export function __resetForTests(): void {
  queue = Promise.resolve();
  askedThisLaunch = false;
}
