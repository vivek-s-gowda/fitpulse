import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { gymConfig } from '../config/gymConfig';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export interface NotificationSettings {
  workoutReminderEnabled: boolean;
  workoutHour: number;
  workoutMinute: number;
  mealReminderEnabled: boolean;
  streakReminderEnabled: boolean;
  classReminderEnabled: boolean;
}

export const DEFAULT_NOTIFICATION_SETTINGS: NotificationSettings = {
  workoutReminderEnabled: true,
  workoutHour: 7,
  workoutMinute: 30,
  mealReminderEnabled: true,
  streakReminderEnabled: true,
  classReminderEnabled: true,
};

export async function ensureNotificationPermissions(): Promise<boolean> {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', {
      name: `${gymConfig.appName} Reminders`,
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 200, 100, 200],
      lightColor: gymConfig.brandColors.primary,
    });
  }

  const existing = await Notifications.getPermissionsAsync();
  if (existing.granted) return true;

  const requested = await Notifications.requestPermissionsAsync();
  return requested.granted;
}

export async function registerExpoPushToken(): Promise<string | null> {
  if (!Device.isDevice) return null;
  const granted = await ensureNotificationPermissions();
  if (!granted) return null;
  try {
    const tokenRes = await Notifications.getExpoPushTokenAsync();
    return tokenRes.data;
  } catch {
    return null;
  }
}

export interface MembershipExpiryInfo {
  planName: string;
  status: string;
  expiresAt: string;
}

function getLocalTodayKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function parseLocalDate(ymd: string): Date | null {
  const parts = ymd.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return null;
  return new Date(parts[0], parts[1] - 1, parts[2]);
}

async function scheduleExpiryCountdownTriggers(
  membership: MembershipExpiryInfo,
): Promise<number> {
  if (Platform.OS === 'web' || membership.status !== 'active') return 0;
  const expiryDate = parseLocalDate(membership.expiresAt);
  if (!expiryDate) return 0;

  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const daysLeft = Math.round((expiryDate.getTime() - todayStart.getTime()) / 86400000);
  if (daysLeft < 0 || daysLeft > 5) return 0;

  let scheduled = 0;
  for (let offset = 0; offset <= daysLeft; offset++) {
    const triggerDate = new Date(
      todayStart.getFullYear(),
      todayStart.getMonth(),
      todayStart.getDate() + offset,
      9,
      0,
      0,
    );
    if (triggerDate.getTime() <= now.getTime()) continue;
    const remainingOnThatDay = daysLeft - offset;
    const title =
      remainingOnThatDay === 0
        ? `Your ${gymConfig.appName} plan expires today`
        : `Plan expiring in ${remainingOnThatDay} day${remainingOnThatDay === 1 ? '' : 's'}`;
    const body =
      remainingOnThatDay === 0
        ? `Renew your ${membership.planName} today to keep gym access & QR check-in active.`
        : `Your ${membership.planName} expires on ${membership.expiresAt}. Renew early at the front desk.`;

    await Notifications.scheduleNotificationAsync({
      content: { title, body, sound: true },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: triggerDate,
      },
    });
    scheduled += 1;
  }

  return scheduled;
}

export async function syncMembershipExpiryNotifications(
  membership?: MembershipExpiryInfo | null,
): Promise<void> {
  if (Platform.OS === 'web' || !membership || membership.status !== 'active') {
    return;
  }
  const expiryDate = parseLocalDate(membership.expiresAt);
  if (!expiryDate) return;

  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const daysLeft = Math.round((expiryDate.getTime() - todayStart.getTime()) / 86400000);
  if (daysLeft < 0 || daysLeft > 5) return;

  const granted = await ensureNotificationPermissions();
  if (!granted) return;

  await scheduleExpiryCountdownTriggers(membership);

  // Also deliver today's once-per-day reminder if not already sent today
  const todayKey = getLocalTodayKey();
  const sentKey = `@fitpulse/expiry_notified_${todayKey}_${membership.expiresAt}`;
  try {
    const alreadySent = await AsyncStorage.getItem(sentKey);
    if (!alreadySent) {
      const title =
        daysLeft === 0
          ? `Your ${gymConfig.appName} plan expires today`
          : `Plan expiring in ${daysLeft} day${daysLeft === 1 ? '' : 's'}`;
      const body =
        daysLeft === 0
          ? `Renew your ${membership.planName} today to avoid losing gym & QR check-in access.`
          : `Your ${membership.planName} expires on ${membership.expiresAt}. Renew early at the front desk.`;
      await Notifications.scheduleNotificationAsync({
        content: { title, body, sound: true },
        trigger: null,
      });
      await AsyncStorage.setItem(sentKey, '1');
    }
  } catch {
    // Ignore storage error
  }
}

export async function syncScheduledReminders(
  settings: NotificationSettings,
  membershipExpiry?: MembershipExpiryInfo | null,
): Promise<{ scheduledCount: number }> {
  if (Platform.OS === 'web') return { scheduledCount: 0 };

  const granted = await ensureNotificationPermissions();
  if (!granted) {
    throw new Error('Enable notifications in device settings to receive reminders.');
  }

  await Notifications.cancelAllScheduledNotificationsAsync();
  let count = 0;

  if (settings.workoutReminderEnabled) {
    await Notifications.scheduleNotificationAsync({
      content: {
        title: `Time to train at ${gymConfig.gymName}`,
        body: 'Check in with your QR pass and keep your streak alive.',
        sound: true,
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DAILY,
        hour: settings.workoutHour,
        minute: settings.workoutMinute,
      },
    });
    count += 1;
  }

  if (settings.mealReminderEnabled) {
    await Notifications.scheduleNotificationAsync({
      content: {
        title: 'Log your meal photo',
        body: 'Snap lunch or dinner to track intake calories and get AI nutrition insights.',
        sound: true,
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DAILY,
        hour: 13,
        minute: 15,
      },
    });
    count += 1;
  }

  if (settings.streakReminderEnabled) {
    await Notifications.scheduleNotificationAsync({
      content: {
        title: 'Daily Burn Check',
        body: `Open ${gymConfig.appName} to review your wearable recovery score and targeted burn.`,
        sound: true,
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DAILY,
        hour: 19,
        minute: 30,
      },
    });
    count += 1;
  }

  if (membershipExpiry) {
    count += await scheduleExpiryCountdownTriggers(membershipExpiry);
  }

  return { scheduledCount: count };
}

export async function scheduleSessionCompleteNotification(
  endMs: number,
  centerName: string,
): Promise<void> {
  if (Platform.OS === 'web') return;
  const granted = await ensureNotificationPermissions();
  if (!granted) return;
  await Notifications.scheduleNotificationAsync({
    content: {
      title: '1-Hour Workout Session Complete',
      body: `Great session at ${centerName}! Remember to log your sets and hydrate.`,
      sound: true,
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: new Date(endMs),
    },
  });
}

export async function sendInstantLocalNotification(params: {
  title: string;
  body: string;
}): Promise<void> {
  if (Platform.OS === 'web') return;
  const granted = await ensureNotificationPermissions();
  if (!granted) return;
  await Notifications.scheduleNotificationAsync({
    content: {
      title: params.title,
      body: params.body,
      sound: true,
    },
    trigger: null,
  });
}
