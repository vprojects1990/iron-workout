import { eq } from 'drizzle-orm';
import { db } from '@/db';
import { userSettings } from '@/db/schema';
import { logError } from '@/utils/errorLog';
import { Alert } from 'react-native';
import { applyPreferences, getPreferences, type Preferences } from '@/utils/personalisation';

export function update(patch: Partial<Preferences>) {
  const next = { ...getPreferences(), ...patch };
  try {
    db.update(userSettings).set({ personalisation: JSON.stringify(next) }).where(eq(userSettings.id, 'default')).run();
    applyPreferences(next);
    return true;
  } catch (error) {
    logError('save-preferences', error);
    Alert.alert('Couldn’t save settings', 'Please try again.');
    return false;
  }
}
