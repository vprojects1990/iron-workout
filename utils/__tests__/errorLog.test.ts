/**
 * On-device error log: entry format, redaction, rotation, reading, clearing,
 * never-throw behaviour and the global handler wrapper.
 */

// In-memory file system keyed by path ("logs/errors.log")
const mockFiles = new Map<string, string>();
const mockDirs = new Set<string>();
let mockFail = false;

jest.mock('expo-file-system', () => {
  const pathOf = (parent: any, name?: string) =>
    [parent?.path ?? '', name ?? ''].filter(Boolean).join('/');

  class MockDirectory {
    path: string;
    constructor(parent: any, name?: string) {
      this.path = pathOf(parent, name);
    }
    get exists() {
      return mockDirs.has(this.path);
    }
    create() {
      mockDirs.add(this.path);
    }
  }

  class MockFile {
    path: string;
    constructor(parent: any, name?: string) {
      this.path = pathOf(parent, name);
    }
    get uri() {
      return `file:///${this.path}`;
    }
    get exists() {
      return mockFiles.has(this.path);
    }
    get size() {
      return Buffer.byteLength(mockFiles.get(this.path) ?? '', 'utf8');
    }
    create() {
      if (mockFail) throw new Error('disk full');
      mockFiles.set(this.path, '');
    }
    write(content: string) {
      mockFiles.set(this.path, content);
    }
    delete() {
      mockFiles.delete(this.path);
    }
    move(dest: MockFile) {
      mockFiles.set(dest.path, mockFiles.get(this.path) ?? '');
      mockFiles.delete(this.path);
    }
    textSync() {
      return mockFiles.get(this.path) ?? '';
    }
    open() {
      // Like the native FileHandle: opens at offset 0 and writes at the current offset
      const path = this.path;
      return {
        offset: 0 as number | null,
        get size() {
          return Buffer.byteLength(mockFiles.get(path) ?? '', 'utf8');
        },
        writeBytes(bytes: Uint8Array) {
          if (mockFail) throw new Error('disk full');
          const current = Buffer.from(mockFiles.get(path) ?? '', 'utf8');
          const at = this.offset ?? 0;
          const chunk = Buffer.from(bytes);
          const next = Buffer.concat([current.subarray(0, at), chunk, current.subarray(at + chunk.length)]);
          mockFiles.set(path, next.toString('utf8'));
          this.offset = at + chunk.length;
        },
        close() {},
      };
    }
  }

  return {
    File: MockFile,
    Directory: MockDirectory,
    Paths: { document: { path: '' }, cache: { path: 'cache' } },
  };
});

jest.mock('expo-sharing', () => ({ shareAsync: jest.fn(() => Promise.resolve()) }));
jest.mock('expo-constants', () => ({ expoConfig: { version: '9.9.9' } }));

import {
  logError,
  logEvent,
  readErrorLog,
  clearErrorLog,
  buildEntry,
  redact,
  installGlobalErrorHandlers,
  __resetForTests,
  MAX_LOG_BYTES,
} from '../errorLog';

const LOG = 'logs/errors.log';
const ROTATED = 'logs/errors.1.log';

beforeEach(() => {
  mockFiles.clear();
  mockDirs.clear();
  mockFail = false;
  jest.spyOn(console, 'error').mockImplementation(() => {});
  jest.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('logError', () => {
  it('appends one JSON line per error with the expected fields', () => {
    logError('restore', new TypeError('bad file'));
    logError('export', 'plain string');

    const lines = (mockFiles.get(LOG) ?? '').trim().split('\n');
    expect(lines).toHaveLength(2);

    const first = JSON.parse(lines[0]);
    expect(first).toMatchObject({ source: 'restore', name: 'TypeError', message: 'bad file', appVersion: '9.9.9' });
    expect(typeof first.ts).toBe('string');
    expect(first.stack).toContain('bad file');

    expect(JSON.parse(lines[1])).toMatchObject({ source: 'export', name: 'Error', message: 'plain string' });
  });

  it('serialises non-Error values and keeps extra data', () => {
    logError('weird', { code: 42 }, { fatal: true, extra: { screen: 'history' } });
    const entry = JSON.parse((mockFiles.get(LOG) ?? '').trim());
    expect(entry).toMatchObject({ name: 'NonError', message: '{"code":42}', fatal: true, extra: { screen: 'history' } });
  });

  it('never throws when the file system fails', () => {
    mockFail = true;
    expect(() => logError('restore', new Error('x'))).not.toThrow();
  });

  it('rotates the log once it passes the size limit', () => {
    mockDirs.add('logs');
    mockFiles.set(LOG, `${'x'.repeat(MAX_LOG_BYTES)}\n`);
    logError('after-rotation', new Error('fresh'));

    expect(mockFiles.get(ROTATED)?.length).toBeGreaterThanOrEqual(MAX_LOG_BYTES);
    expect(JSON.parse((mockFiles.get(LOG) ?? '').trim()).source).toBe('after-rotation');
  });
});

describe('logEvent', () => {
  it('writes an info note, not an error', () => {
    jest.spyOn(console, 'log').mockImplementation(() => {});
    logEvent('lifecycle', 'Launched');
    const [entry] = readErrorLog();
    expect(entry).toMatchObject({ source: 'lifecycle', name: 'Info', message: 'Launched', level: 'info' });
    expect(entry.stack).toBeUndefined();
  });

  it('never throws when the write fails', () => {
    jest.spyOn(console, 'log').mockImplementation(() => {});
    mockFail = true;
    expect(() => logEvent('lifecycle', 'Launched')).not.toThrow();
  });
});

describe('redact', () => {
  it('removes API keys from messages and stacks', () => {
    expect(redact('GET https://api.nal.usda.gov/x?query=egg&api_key=SECRET123&pageSize=10')).toBe(
      'GET https://api.nal.usda.gov/x?query=egg&api_key=<redacted>&pageSize=10'
    );
    expect(redact('{"api_key":"abc","x":1}')).toBe('{"api_key":"<redacted>","x":1}');
    expect(redact('Authorization: Bearer abc.def')).toBe('Authorization: Bearer <redacted>');
    expect(redact('monkey=banana')).toBe('monkey=banana');
    const entry = buildEntry('food-search', new Error('failed ?api_key=abc'));
    expect(entry.message).not.toContain('abc');
    expect(entry.stack).not.toContain('api_key=abc');
  });
});

describe('database errors', () => {
  it('drops multi-line bound values but keeps stack frames', () => {
    const stack = 'Error: Failed query: update x set notes = ?\nparams: felt strong\nPB on bench,3\n    at save (app.js:1:1)';
    expect(redact(stack)).toBe('Error: Failed query: update x set notes = ?\nparams: <redacted>\n    at save (app.js:1:1)');
  });

  it('drops bound query values, keeping the SQL', () => {
    const msg = 'Failed query: insert into "meal_logs" ("name") values (?)\nparams: Chicken rice bowl,650';
    expect(redact(msg)).toBe('Failed query: insert into "meal_logs" ("name") values (?)\nparams: <redacted>');
  });
});

describe('readErrorLog / clearErrorLog', () => {
  it('returns newest first across both files and skips corrupt lines', () => {
    mockDirs.add('logs');
    const line = (source: string) => JSON.stringify(buildEntry(source, new Error(source)));
    mockFiles.set(ROTATED, `${line('oldest')}\n`);
    mockFiles.set(LOG, `${line('middle')}\nnot json\n${line('newest')}\n`);

    expect(readErrorLog().map(e => e.source)).toEqual(['newest', 'middle', 'oldest']);
    expect(readErrorLog(1).map(e => e.source)).toEqual(['newest']);
  });

  it('clears both files', () => {
    mockFiles.set(LOG, 'a\n');
    mockFiles.set(ROTATED, 'b\n');
    clearErrorLog();
    expect(mockFiles.size).toBe(0);
    expect(readErrorLog()).toEqual([]);
  });
});

describe('ErrorBoundary extra', () => {
  it('caps and redacts each extra value on its own', () => {
    const entry = buildEntry('render', new Error('x'), { extra: { componentStack: `${'\n    in View'.repeat(1000)}`, url: 'a?api_key=zzz' } });
    expect(typeof entry.extra?.componentStack).toBe('string');
    expect((entry.extra?.componentStack as string).length).toBeLessThan(4200);
    expect(entry.extra?.url).toBe('a?api_key=<redacted>');
  });
});

describe('unhandled promise rejections', () => {
  it('are tracked only outside development', () => {
    const g = globalThis as any;
    const originalDev = g.__DEV__;
    const originalHermes = g.HermesInternal;
    const originalErrorUtils = g.ErrorUtils;
    let options: any;
    g.HermesInternal = { enablePromiseRejectionTracker: (o: any) => { options = o; } };
    g.ErrorUtils = undefined;
    try {
      g.__DEV__ = true;
      __resetForTests();
      installGlobalErrorHandlers();
      expect(options).toBeUndefined();

      g.__DEV__ = false;
      __resetForTests();
      installGlobalErrorHandlers();
      expect(options.allRejections).toBe(true);
      options.onUnhandled(1, new Error('lost promise'));
      expect(JSON.parse((mockFiles.get(LOG) ?? '').trim())).toMatchObject({ source: 'unhandled-promise', message: 'lost promise' });
    } finally {
      g.__DEV__ = originalDev;
      g.HermesInternal = originalHermes;
      g.ErrorUtils = originalErrorUtils;
    }
  });
});

describe('installGlobalErrorHandlers', () => {
  it('logs uncaught errors, then calls the previous handler with the same arguments', () => {
    const previous = jest.fn();
    let installedHandler: ((e: unknown, fatal?: boolean) => void) | undefined;
    const g = globalThis as any;
    const original = g.ErrorUtils;
    g.ErrorUtils = {
      getGlobalHandler: () => previous,
      setGlobalHandler: (h: any) => {
        installedHandler = h;
      },
    };
    try {
      __resetForTests();
      installGlobalErrorHandlers();
      const err = new Error('boom');
      installedHandler?.(err, true);

      expect(previous).toHaveBeenCalledWith(err, true);
      expect(JSON.parse((mockFiles.get(LOG) ?? '').trim())).toMatchObject({ source: 'global', fatal: true, message: 'boom' });

      // Idempotent: a second call doesn't wrap again
      const setSpy = jest.spyOn(g.ErrorUtils, 'setGlobalHandler');
      installGlobalErrorHandlers();
      expect(setSpy).not.toHaveBeenCalled();
    } finally {
      g.ErrorUtils = original;
    }
  });
});
