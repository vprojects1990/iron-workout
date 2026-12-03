import { AppState, type AppStateStatus } from 'react-native';
import { logEvent } from './errorLog';

/**
 * Diagnostics for the white screen seen when returning to the app (v1.14.2).
 * Writes info notes to the Error Log so the two possible causes can be told apart:
 * - "Went to the background" followed by "Launched" (with no "Back from the background")
 *   means iOS closed the app while it was away, and it started again from scratch.
 * - "Screen mounted again" with no new "Launched" means the screens were rebuilt inside
 *   the running app (a scene reconnect).
 */

let bootAt = 0;
let mounts = 0;
let installed = false;
let backgroundAt: number | null = null;
let lastState: AppStateStatus = 'unknown';

function seconds(ms: number): string {
  return `${Math.round(ms / 100) / 10}s`;
}

/** Call once at module scope in the root layout. Idempotent. */
export function installLifecycleLog(now: () => number = Date.now): void {
  if (installed) return;
  installed = true;
  bootAt = now();
  lastState = AppState.currentState;
  logEvent('lifecycle', `Launched (${lastState === 'active' ? 'in the foreground' : `state ${lastState}`})`);

  AppState.addEventListener('change', next => {
    const t = now();
    if (next === 'background' && lastState !== 'background') {
      backgroundAt = t;
      logEvent('lifecycle', 'Went to the background');
    } else if (next === 'active' && lastState === 'background') {
      const away = backgroundAt == null ? '' : ` after ${seconds(t - backgroundAt)}`;
      logEvent('lifecycle', `Back from the background${away}`);
      backgroundAt = null;
    }
    lastState = next;
  });
}

/** Call from the root layout's mount effect. */
export function logRootMount(now: () => number = Date.now): void {
  mounts += 1;
  const age = seconds(now() - bootAt);
  logEvent('lifecycle', mounts === 1 ? `Screen mounted ${age} after launch` : `Screen mounted again (#${mounts}), ${age} after launch`);
}

/** Record how long the database took to get ready at launch. */
export function logDatabaseReady(ms: number): void {
  logEvent('lifecycle', `Database ready in ${ms} ms`);
}

/** Test-only. */
export function __resetForTests(): void {
  bootAt = 0;
  mounts = 0;
  installed = false;
  backgroundAt = null;
  lastState = 'unknown';
}
