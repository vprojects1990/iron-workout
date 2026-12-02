import { RestActivityNativeModule } from '@/modules/rest-activity';
import { logError } from '@/utils/errorLog';

/**
 * The rest countdown on the Lock Screen and in the Dynamic Island (an iOS Live Activity).
 *
 * Kept in step with the in-app rest timer, like utils/restNotification.ts: started when a rest
 * begins, moved by −15 / +15, ended on Skip, the next set, finishing or abandoning the workout,
 * or when rest runs out in the app. iOS counts down and switches to "Rest over" by itself, so
 * nothing runs in the background. Does nothing where the native module isn't built in (Expo Go,
 * tests) or Live Activities are turned off; the "Rest over" notification still works then.
 */

/** What the Lock Screen says about the set after this rest. */
export interface RestActivityInfo {
  /** "Next: Squat, set 3 of 4" */
  next: string;
  /** "Last time 80 kg × 8", or null */
  lastTime: string | null;
  /** "Time for set 3" */
  overText: string;
}

export interface RestActivityTarget {
  startedAtMs: number;
  endsAtMs: number;
  info: RestActivityInfo;
}

type Native = NonNullable<typeof RestActivityNativeModule>;

let queue: Promise<void> = Promise.resolve();
/** What's showing now, so ±15 updates the running activity instead of starting a new one. */
let shown: { info: RestActivityInfo; startedAtMs: number; endsAtMs: number } | null = null;
let clearedThisLaunch = false;
/** A rest ran out while the app was in the background; end its activity on return. */
let endWhenActive = false;
let native: Native | null = RestActivityNativeModule;

function supported(): boolean {
  try {
    return native !== null && native.isSupported();
  } catch (e) {
    logError('rest-activity', e);
    return false;
  }
}

/**
 * Show `target`, or end the activity when it's null or rest has run out.
 * Calls run one after another so a quick +15 / Skip can't race a start.
 *
 * `inBackground`: the app isn't on screen, so a rest ending now ran out on its own (Skip and
 * finishing need the app). The activity is left showing "Rest over" (iOS switches it at the end
 * time) and removed when the app is next opened; see `onAppActive`.
 */
export function syncRestActivity(
  target: RestActivityTarget | null,
  options: { now?: number; inBackground?: boolean } = {}
): Promise<void> {
  queue = queue
    .then(async () => {
      if (!native) return;
      const now = options.now ?? Date.now();
      const live = target !== null && target.endsAtMs > now;
      if (!live) {
        if (options.inBackground && shown !== null) {
          endWhenActive = true;
          return;
        }
        // Also clears one left over from before the app was closed (once per launch is enough)
        if (shown !== null || !clearedThisLaunch) {
          shown = null;
          endWhenActive = false;
          await native.end();
          clearedThisLaunch = true;
        }
        return;
      }
      endWhenActive = false;
      if (!supported()) return;
      if (shown && shown.info === target.info) {
        if (shown.endsAtMs === target.endsAtMs && shown.startedAtMs === target.startedAtMs) return;
        shown = { ...target };
        await native.update(target.startedAtMs, target.endsAtMs);
        return;
      }
      shown = { ...target };
      await native.start({
        startedAtMs: target.startedAtMs,
        endsAtMs: target.endsAtMs,
        next: target.info.next,
        lastTime: target.info.lastTime,
        overText: target.info.overText,
      });
      clearedThisLaunch = true; // start() ends any earlier activity itself
    })
    .catch(e => {
      // A failed start leaves nothing showing; the next sync starts afresh
      shown = null;
      logError('rest-activity', e);
    });
  return queue;
}

/** The app is back on screen: remove a "Rest over" activity left from a rest that ran out meanwhile. */
export function onAppActive(): Promise<void> {
  if (!endWhenActive) return queue;
  return syncRestActivity(null);
}

/** Test-only. */
export function __resetForTests(module: Native | null): void {
  queue = Promise.resolve();
  shown = null;
  clearedThisLaunch = false;
  endWhenActive = false;
  native = module;
}
