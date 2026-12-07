import * as Haptics from 'expo-haptics';
import { useSettings } from '@/store/settings';

const enabled = () => useSettings.getState().hapticsEnabled;
const safe = (p: Promise<void>) => p.catch(() => undefined);

/** Haptic vocabulary: keep it small so feedback stays meaningful. */
export const haptics = {
  tap: () => enabled() && safe(Haptics.selectionAsync()),
  press: () => enabled() && safe(Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)),
  success: () => enabled() && safe(Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)),
  warning: () => enabled() && safe(Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)),
  error: () => enabled() && safe(Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error)),
};
