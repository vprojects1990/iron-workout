import * as Native from 'expo-haptics';
import { getPreferences } from './personalisation';

export { ImpactFeedbackStyle, NotificationFeedbackType } from 'expo-haptics';
export const selectionAsync = () => getPreferences().haptics ? Native.selectionAsync() : Promise.resolve();
export const impactAsync = (style?: Native.ImpactFeedbackStyle) =>
  getPreferences().haptics ? Native.impactAsync(style) : Promise.resolve();
export const notificationAsync = (type?: Native.NotificationFeedbackType) =>
  getPreferences().haptics ? Native.notificationAsync(type) : Promise.resolve();

// The timer alert has its own switch, separate from interface feedback.
export const timerAlert = () => getPreferences().timerVibration
  ? Native.notificationAsync(Native.NotificationFeedbackType.Success) : Promise.resolve();
