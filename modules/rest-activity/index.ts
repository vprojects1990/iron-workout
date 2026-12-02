import { requireOptionalNativeModule } from 'expo-modules-core';

export interface RestActivityStart {
  /** Epoch ms when the rest began. */
  startedAtMs: number;
  /** Epoch ms when the rest ends. */
  endsAtMs: number;
  /** "Next: Squat, set 3 of 4" */
  next: string;
  /** "Last time 80 kg × 8", or null. */
  lastTime: string | null;
  /** Shown once rest is over: "Time for set 3" */
  overText: string;
}

interface RestActivityNative {
  isSupported(): boolean;
  start(options: RestActivityStart): Promise<void>;
  update(startedAtMs: number, endsAtMs: number): Promise<void>;
  end(): Promise<void>;
}

/** Null in Expo Go, on Android and in tests: the native code is only in the installed iOS build. */
export const RestActivityNativeModule = requireOptionalNativeModule<RestActivityNative>('RestActivity');
