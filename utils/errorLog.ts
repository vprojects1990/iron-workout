import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import Constants from 'expo-constants';

/**
 * On-device error log. Every caught error, render crash, uncaught JS exception and
 * unhandled promise rejection is appended as one JSON line to
 * `<Documents>/logs/errors.log`, which is private to the app. Viewed and shared from
 * Settings → Error Log.
 *
 * Writes are synchronous so a fatal error is on disk before the app dies.
 * Nothing here ever throws: a broken logger must not break the app.
 */

export type ErrorLogEntry = {
  ts: string;
  source: string;
  name: string;
  message: string;
  stack?: string;
  fatal?: boolean;
  extra?: Record<string, unknown>;
  appVersion: string;
  /** 'info' marks a diagnostic note from logEvent rather than an error */
  level?: 'info';
};

export const LOG_DIR = 'logs';
export const LOG_FILE = 'errors.log';
export const ROTATED_FILE = 'errors.1.log';
export const MAX_LOG_BYTES = 256 * 1024;
const MAX_MESSAGE = 2 * 1024;
const MAX_STACK = 8 * 1024;
const MAX_EXTRA = 4 * 1024;

function logDir(): Directory {
  return new Directory(Paths.document, LOG_DIR);
}

function logFile(name: string = LOG_FILE): File {
  return new File(logDir(), name);
}

/**
 * Remove anything that looks like a credential (e.g. the USDA `api_key` in a fetch URL,
 * or `"api_key":"…"` in JSON) and the bound values of failed database queries, which
 * can contain workout and meal data.
 */
export function redact(text: string): string {
  return text
    .replace(/\nparams: [\s\S]*?(?=\n\s+at |$)/g, '\nparams: <redacted>')
    .replace(/(?<![A-Za-z0-9])(api_key|apikey|access_token|token|key)(=|%3D)([^&\s"']+)/gi, '$1$2<redacted>')
    .replace(/("(?:api_key|apikey|access_token|token|key)"\s*:\s*")([^"]*)"/gi, '$1<redacted>"')
    .replace(/(Bearer\s+)[A-Za-z0-9._~+/=-]+/g, '$1<redacted>');
}

function cap(text: string, max: number): string {
  return text.length > max ? `${text.substring(0, max)}…[truncated]` : text;
}

function describe(error: unknown): { name: string; message: string; stack?: string } {
  if (error instanceof Error) {
    return { name: cap(error.name || 'Error', 100), message: error.message, stack: error.stack };
  }
  if (typeof error === 'string') return { name: 'Error', message: error };
  try {
    return { name: 'NonError', message: JSON.stringify(error) ?? String(error) };
  } catch {
    return { name: 'NonError', message: String(error) };
  }
}

export function buildEntry(
  source: string,
  error: unknown,
  options: { fatal?: boolean; extra?: Record<string, unknown> } = {}
): ErrorLogEntry {
  const { name, message, stack } = describe(error);
  const entry: ErrorLogEntry = {
    ts: new Date().toISOString(),
    source,
    name,
    message: cap(redact(message), MAX_MESSAGE),
    appVersion: Constants.expoConfig?.version ?? 'unknown',
  };
  if (stack) entry.stack = cap(redact(stack), MAX_STACK);
  if (options.fatal !== undefined) entry.fatal = options.fatal;
  if (options.extra) {
    // Cap and redact each value on its own, so a long component stack stays readable
    const extra: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(options.extra)) {
      if (value === undefined) continue;
      try {
        const text = typeof value === 'string' ? value : JSON.stringify(value);
        extra[key] = cap(redact(text ?? String(value)), MAX_EXTRA);
      } catch {
        extra[key] = '[unserializable]';
      }
    }
    entry.extra = extra;
  }
  return entry;
}

function rotateIfNeeded(file: File): void {
  if (!file.exists || file.size < MAX_LOG_BYTES) return;
  try {
    const rotated = logFile(ROTATED_FILE);
    if (rotated.exists) rotated.delete();
    file.move(rotated);
  } catch {
    // If rotation keeps failing, start over rather than stop logging for good
    file.delete();
  }
}

function append(line: string): void {
  const dir = logDir();
  if (!dir.exists) dir.create({ intermediates: true });
  let file = logFile();
  rotateIfNeeded(file);
  file = logFile();
  if (!file.exists) file.create();
  const handle = file.open();
  try {
    const end = handle.size;
    // Without a known end, a write would land at offset 0 and overwrite older entries
    if (end == null) return;
    handle.offset = end;
    handle.writeBytes(new TextEncoder().encode(line));
  } finally {
    handle.close();
  }
}

/** Record an error. Safe to call anywhere; never throws. */
export function logError(
  source: string,
  error: unknown,
  options: { fatal?: boolean; extra?: Record<string, unknown> } = {}
): void {
  if (__DEV__) console.error(`[${source}]`, error);
  try {
    append(`${JSON.stringify(buildEntry(source, error, options))}\n`);
  } catch (e) {
    if (__DEV__) console.warn('errorLog: failed to write', e);
  }
}

/**
 * Record a diagnostic note (not an error), such as an app launch or a return from the
 * background. Shown muted in the Error Log. Safe to call anywhere; never throws.
 */
export function logEvent(source: string, message: string, extra?: Record<string, unknown>): void {
  if (__DEV__) console.log(`[${source}] ${message}`);
  try {
    const entry = buildEntry(source, message, { extra });
    entry.name = 'Info';
    entry.level = 'info';
    append(`${JSON.stringify(entry)}\n`);
  } catch (e) {
    if (__DEV__) console.warn('errorLog: failed to write', e);
  }
}

function readLines(name: string): ErrorLogEntry[] {
  const file = logFile(name);
  if (!file.exists) return [];
  const entries: ErrorLogEntry[] = [];
  for (const line of file.textSync().split('\n')) {
    if (!line.trim()) continue;
    try {
      entries.push(JSON.parse(line) as ErrorLogEntry);
    } catch {
      // skip a partially written or corrupt line
    }
  }
  return entries;
}

/** Newest first, across the current and rotated files. */
export function readErrorLog(limit = 500): ErrorLogEntry[] {
  try {
    return [...readLines(ROTATED_FILE), ...readLines(LOG_FILE)].reverse().slice(0, limit);
  } catch {
    return [];
  }
}

export function clearErrorLog(): void {
  for (const name of [LOG_FILE, ROTATED_FILE]) {
    const file = logFile(name);
    if (file.exists) file.delete();
  }
}

/** Remove shared copies left in the cache (e.g. the app was closed while the share sheet was open). */
function sweepSharedLogs(): void {
  try {
    for (const item of new Directory(Paths.cache).list()) {
      if (item instanceof File && /^ironworkout-errors-.*\.log$/.test(item.name)) item.delete();
    }
  } catch {
    // best effort
  }
}

/** Share both log files as one temporary .log file. */
export async function shareErrorLog(): Promise<void> {
  const parts = [ROTATED_FILE, LOG_FILE]
    .map(name => logFile(name))
    .filter(f => f.exists)
    .map(f => f.textSync());
  sweepSharedLogs();
  const date = new Date().toISOString().substring(0, 10);
  const out = new File(Paths.cache, `ironworkout-errors-${date}.log`);
  try {
    out.create();
    out.write(parts.join(''));
    await Sharing.shareAsync(out.uri, {
      mimeType: 'text/plain',
      dialogTitle: 'Iron Workout Error Log',
      UTI: 'public.plain-text',
    });
  } finally {
    if (out.exists) out.delete();
  }
}

type GlobalHandler = (error: unknown, isFatal?: boolean) => void;
type ErrorUtilsLike = { getGlobalHandler(): GlobalHandler; setGlobalHandler(h: GlobalHandler): void };
type HermesLike = {
  enablePromiseRejectionTracker?: (options: {
    allRejections: boolean;
    onUnhandled: (id: number, rejection: unknown) => void;
    onHandled?: (id: number) => void;
  }) => void;
};

let installed = false;

/**
 * Log uncaught JS errors (then hand them to React Native's handler as before) and,
 * outside development, unhandled promise rejections. Idempotent.
 */
export function installGlobalErrorHandlers(): void {
  if (installed) return;
  installed = true;
  const g = globalThis as unknown as { ErrorUtils?: ErrorUtilsLike; HermesInternal?: HermesLike };

  const errorUtils = g.ErrorUtils;
  if (errorUtils) {
    const previous = errorUtils.getGlobalHandler();
    errorUtils.setGlobalHandler((error, isFatal) => {
      try {
        logError('global', error, { fatal: !!isFatal });
      } finally {
        previous(error, isFatal);
      }
    });
  }

  // React Native only installs its own rejection tracker in development
  if (!__DEV__) {
    g.HermesInternal?.enablePromiseRejectionTracker?.({
      allRejections: true,
      onUnhandled: (_id, rejection) => logError('unhandled-promise', rejection),
    });
  }
}

/** Test-only: allow installGlobalErrorHandlers to run again. */
export function __resetForTests(): void {
  installed = false;
}
