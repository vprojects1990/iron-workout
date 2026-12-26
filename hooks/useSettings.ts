import { useState, useEffect, useCallback } from 'react';
import { db } from '@/db';
import { userSettings, UserSettings } from '@/db/schema';
import { eq, sql } from 'drizzle-orm';
import { logError } from '@/utils/errorLog';
import { withHint, type HintId } from '@/utils/workoutHints';

export type WeightUnit = 'kg' | 'lbs';
export type Theme = 'light' | 'dark' | 'system';

const DEFAULT_SETTINGS: UserSettings = {
  id: 'default',
  weightUnit: 'kg',
  defaultRestSeconds: 90,
  theme: 'system',
  hintsSeen: '',
  personalisation: '{}',
};


export function useSettings() {
  const [settings, setSettings] = useState<UserSettings>(DEFAULT_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  const fetchSettings = useCallback(async () => {
    try {
      setLoading(true);
      const result = await db
        .select()
        .from(userSettings)
        .where(eq(userSettings.id, 'default'))
        .limit(1);

      const row = result[0];
      if (row) {
        // Keep any tip marked seen while this was loading
        setSettings(prev => ({
          ...row,
          hintsSeen: prev.hintsSeen
            .split(',')
            .filter(Boolean)
            .reduce((acc, h) => withHint(acc, h as HintId), row.hintsSeen),
        }));
      } else {
        // Create default settings if not exist
        await db.insert(userSettings).values(DEFAULT_SETTINGS);
        setSettings(DEFAULT_SETTINGS);
      }
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e : new Error('Failed to fetch settings'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSettings();
  }, [fetchSettings]);

  const updateWeightUnit = useCallback(async (unit: WeightUnit) => {
    try {
      await db
        .update(userSettings)
        .set({ weightUnit: unit })
        .where(eq(userSettings.id, 'default'));
      setSettings(prev => ({ ...prev, weightUnit: unit }));
    } catch (e) {
      setError(e instanceof Error ? e : new Error('Failed to update weight unit'));
    }
  }, []);

  const updateDefaultRestSeconds = useCallback(async (seconds: number) => {
    try {
      await db
        .update(userSettings)
        .set({ defaultRestSeconds: seconds })
        .where(eq(userSettings.id, 'default'));
      setSettings(prev => ({ ...prev, defaultRestSeconds: seconds }));
    } catch (e) {
      setError(e instanceof Error ? e : new Error('Failed to update rest time'));
    }
  }, []);

  /**
   * Never show this hint again. The stored list is merged in SQL, so it's right whatever this
   * screen has loaded (a mark before settings load can't wipe earlier hints). Best effort: a
   * failed write just shows the tip once more next time.
   */
  const markHintSeen = useCallback(async (id: HintId) => {
    setSettings(prev => ({ ...prev, hintsSeen: withHint(prev.hintsSeen, id) }));
    try {
      await db.run(sql`
        UPDATE user_settings SET hints_seen = CASE
          WHEN hints_seen = '' THEN ${id}
          WHEN (',' || hints_seen || ',') LIKE ${`%,${id},%`} THEN hints_seen
          ELSE hints_seen || ',' || ${id}
        END
        WHERE id = 'default'
      `);
    } catch (e) {
      logError('save-hint-seen', e);
    }
  }, []);

  const updateTheme = useCallback(async (theme: Theme) => {
    try {
      await db
        .update(userSettings)
        .set({ theme })
        .where(eq(userSettings.id, 'default'));
      setSettings(prev => ({ ...prev, theme }));
    } catch (e) {
      setError(e instanceof Error ? e : new Error('Failed to update theme'));
    }
  }, []);

  return {
    settings,
    loading,
    error,
    refetch: fetchSettings,
    updateWeightUnit,
    updateDefaultRestSeconds,
    updateTheme,
    markHintSeen,
  };
}

// Utility function to convert weight based on unit
export function convertWeight(weightKg: number, unit: WeightUnit): number {
  if (unit === 'lbs') {
    return Math.round(weightKg * 2.20462 * 10) / 10;
  }
  return weightKg;
}

// Utility function to convert weight to kg for storage.
// Kept to 3 decimals so a value logged in lbs round-trips back to the same lbs figure.
export function convertToKg(weight: number, unit: WeightUnit): number {
  if (unit === 'lbs') {
    return Math.round((weight / 2.20462) * 1000) / 1000;
  }
  return weight;
}
