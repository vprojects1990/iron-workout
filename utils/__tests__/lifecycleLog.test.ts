const mockListeners: ((s: string) => void)[] = [];
jest.mock('react-native', () => ({
  AppState: {
    currentState: 'active',
    addEventListener: (_: string, cb: (s: string) => void) => {
      mockListeners.push(cb);
      return { remove: () => {} };
    },
  },
}));
jest.mock('../errorLog', () => ({ logEvent: jest.fn() }));

import { installLifecycleLog, logRootMount, logDatabaseReady, __resetForTests } from '../lifecycleLog';
import { logEvent } from '../errorLog';

const messages = () => (logEvent as jest.Mock).mock.calls.map(c => c[1]);

beforeEach(() => {
  __resetForTests();
  mockListeners.length = 0;
  (logEvent as jest.Mock).mockClear();
});

describe('lifecycle log', () => {
  it('records a launch once, however often it is installed', () => {
    installLifecycleLog(() => 0);
    installLifecycleLog(() => 0);
    expect(messages()).toEqual(['Launched (in the foreground)']);
    expect(mockListeners).toHaveLength(1);
  });

  it('records leaving and coming back with the time away', () => {
    let t = 0;
    installLifecycleLog(() => t);
    const emit = mockListeners[0];
    emit('inactive'); // Control Centre: not logged
    emit('active');
    t = 1000;
    emit('inactive');
    emit('background');
    t = 43_000;
    emit('active');
    expect(messages().slice(1)).toEqual(['Went to the background', 'Back from the background after 42s']);
  });

  it('tells a first mount from a remount in the same launch', () => {
    let t = 0;
    installLifecycleLog(() => t);
    t = 800;
    logRootMount(() => t);
    t = 60_000;
    logRootMount(() => t);
    expect(messages().slice(1)).toEqual([
      'Screen mounted 0.8s after launch',
      'Screen mounted again (#2), 60s after launch',
    ]);
  });

  it('records how long the database took', () => {
    logDatabaseReady(120);
    expect(messages()).toEqual(['Database ready in 120 ms']);
  });
});
