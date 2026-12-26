import { NativeModules, Platform } from 'react-native';
import * as AuthSession from 'expo-auth-session';
import * as WebBrowser from 'expo-web-browser';
import { gymConfig } from '../config/gymConfig';
import { deleteSecureItem, getSecureItem, setSecureItem } from './secureStorage';

WebBrowser.maybeCompleteAuthSession();

const FITBIT_TOKEN_KEY = `${gymConfig.appSlug.replace(/[^a-z0-9_-]/gi, '_')}_fitbit_token`;

export type HealthProvider = 'apple_health' | 'health_connect' | 'fitbit';

export interface HealthSnapshot {
  provider: HealthProvider;
  syncedAtIso: string;
  steps: number;
  activeCalories: number;
  sleepMinutes: number;
  restingHeartRate: number;
  distanceKm: number;
  activeMinutes: number;
  recoveryScore: number; // 0..100
}

export interface HealthInsight {
  id: string;
  title: string;
  detail: string;
  tone: 'positive' | 'info' | 'warning';
}

export interface HealthConnectionStatus {
  appleHealthAvailable: boolean;
  healthConnectAvailable: boolean;
  fitbitConfigured: boolean;
  connectedProvider: HealthProvider | null;
}

export function getFitbitClientId(): string {
  return (process.env.EXPO_PUBLIC_FITBIT_CLIENT_ID ?? '').trim();
}

export async function getHealthConnectionStatus(): Promise<HealthConnectionStatus> {
  const fitbitToken = await getSecureItem(FITBIT_TOKEN_KEY).catch(() => null);
  const hasAppleHealthNative =
    Platform.OS === 'ios' && Boolean(NativeModules.AppleHealthKit);
  const hasHealthConnectNative =
    Platform.OS === 'android' && Boolean(NativeModules.HealthConnect);

  return {
    appleHealthAvailable: hasAppleHealthNative,
    healthConnectAvailable: hasHealthConnectNative,
    fitbitConfigured: getFitbitClientId().length > 0,
    connectedProvider: fitbitToken
      ? 'fitbit'
      : hasAppleHealthNative
        ? 'apple_health'
        : hasHealthConnectNative
          ? 'health_connect'
          : null,
  };
}

function computeRecoveryScore(snapshot: {
  sleepMinutes: number;
  restingHeartRate: number;
  activeMinutes: number;
}): number {
  const sleepScore = Math.min(45, (snapshot.sleepMinutes / 480) * 45);
  const hrScore =
    snapshot.restingHeartRate <= 60
      ? 35
      : Math.max(10, 35 - (snapshot.restingHeartRate - 60) * 1.1);
  const activityScore = Math.min(20, (snapshot.activeMinutes / 45) * 20);
  return Math.round(Math.min(100, sleepScore + hrScore + activityScore));
}

export async function connectAndSyncFitbit(): Promise<HealthSnapshot> {
  const clientId = getFitbitClientId();
  if (!clientId) {
    throw new Error(
      'Set EXPO_PUBLIC_FITBIT_CLIENT_ID in .env (from dev.fitbit.com) to authorize and sync live Fitbit tracker data.',
    );
  }

  let token = await getSecureItem(FITBIT_TOKEN_KEY);

  if (!token) {
    const discovery = {
      authorizationEndpoint: 'https://www.fitbit.com/oauth2/authorize',
      tokenEndpoint: 'https://api.fitbit.com/oauth2/token',
    };
    const redirectUri = AuthSession.makeRedirectUri({
      scheme: gymConfig.appSlug,
    });
    const request = new AuthSession.AuthRequest({
      clientId,
      scopes: ['activity', 'heartrate', 'sleep', 'profile'],
      redirectUri,
      responseType: AuthSession.ResponseType.Code,
      usePKCE: true,
    });
    const result = await request.promptAsync(discovery);
    if (result.type !== 'success' || !result.params.code) {
      throw new Error('Fitbit authorization was cancelled.');
    }

    const tokenRes = await AuthSession.exchangeCodeAsync(
      {
        clientId,
        code: result.params.code,
        redirectUri,
        extraParams: request.codeVerifier
          ? { code_verifier: request.codeVerifier }
          : undefined,
      },
      discovery,
    );
    token = tokenRes.accessToken;
    await setSecureItem(FITBIT_TOKEN_KEY, token);
  }

  const today = new Date().toISOString().slice(0, 10);
  const headers = { Authorization: `Bearer ${token}` };

  const [activityRes, sleepRes, hrRes] = await Promise.all([
    fetch(`https://api.fitbit.com/1/user/-/activities/date/${today}.json`, {
      headers,
    }),
    fetch(`https://api.fitbit.com/1.2/user/-/sleep/date/${today}.json`, {
      headers,
    }),
    fetch(
      `https://api.fitbit.com/1/user/-/activities/heart/date/${today}/1d.json`,
      { headers },
    ),
  ]);

  if (activityRes.status === 401) {
    await deleteSecureItem(FITBIT_TOKEN_KEY);
    throw new Error('Fitbit session expired. Please reconnect Fitbit.');
  }

  const activityJson = (await activityRes.json().catch(() => ({}))) as {
    summary?: {
      steps?: number;
      activityCalories?: number;
      caloriesOut?: number;
      veryActiveMinutes?: number;
      fairlyActiveMinutes?: number;
      distances?: { activity: string; distance: number }[];
    };
  };
  const sleepJson = (await sleepRes.json().catch(() => ({}))) as {
    summary?: { totalMinutesAsleep?: number };
  };
  const hrJson = (await hrRes.json().catch(() => ({}))) as {
    'activities-heart'?: { value?: { restingHeartRate?: number } }[];
  };

  const steps = activityJson.summary?.steps ?? 0;
  const activeCalories = activityJson.summary?.activityCalories ?? 0;
  const activeMinutes =
    (activityJson.summary?.veryActiveMinutes ?? 0) +
    (activityJson.summary?.fairlyActiveMinutes ?? 0);
  const distanceEntry = activityJson.summary?.distances?.find(
    (d) => d.activity === 'total',
  );
  const sleepMinutes = sleepJson.summary?.totalMinutesAsleep ?? 0;
  const restingHeartRate =
    hrJson['activities-heart']?.[0]?.value?.restingHeartRate ?? 0;

  const snapshot: HealthSnapshot = {
    provider: 'fitbit',
    syncedAtIso: new Date().toISOString(),
    steps,
    activeCalories,
    sleepMinutes,
    restingHeartRate,
    distanceKm: Number((distanceEntry?.distance ?? 0).toFixed(2)),
    activeMinutes,
    recoveryScore: computeRecoveryScore({
      sleepMinutes,
      restingHeartRate: restingHeartRate || 64,
      activeMinutes,
    }),
  };

  return snapshot;
}

export async function disconnectFitbit(): Promise<void> {
  await deleteSecureItem(FITBIT_TOKEN_KEY);
}

/**
 * Triggers native Apple HealthKit or Android Health Connect authorization & sync
 * when compiled into a native dev/production build with HealthKit / Health Connect enabled.
 */
export async function syncNativeHealthPlatform(
  platform: 'apple_health' | 'health_connect',
): Promise<HealthSnapshot> {
  if (platform === 'apple_health') {
    const kit = NativeModules.AppleHealthKit;
    if (!kit) {
      throw new Error(
        'Apple HealthKit requires a native iOS development or store build with the HealthKit capability enabled.',
      );
    }
    return new Promise((resolve, reject) => {
      const permissions = {
        permissions: {
          read: ['Steps', 'ActiveEnergyBurned', 'SleepAnalysis', 'HeartRate', 'DistanceWalkingRunning'],
        },
      };
      kit.initHealthKit(permissions, (initErr: unknown) => {
        if (initErr) {
          reject(new Error('Apple Health permission was not granted.'));
          return;
        }
        const options = {
          startDate: new Date(new Date().setHours(0, 0, 0, 0)).toISOString(),
          endDate: new Date().toISOString(),
        };
        kit.getStepCount(options, (_e: unknown, res: { value?: number }) => {
          const steps = Math.round(res?.value ?? 0);
          kit.getActiveEnergyBurned(
            options,
            (_e2: unknown, energy: { value?: number }[]) => {
              const activeCalories = Math.round(
                (energy ?? []).reduce((a, b) => a + (b?.value ?? 0), 0),
              );
              const snapshot: HealthSnapshot = {
                provider: 'apple_health',
                syncedAtIso: new Date().toISOString(),
                steps,
                activeCalories,
                sleepMinutes: 0,
                restingHeartRate: 0,
                distanceKm: Number((steps * 0.00076).toFixed(2)),
                activeMinutes: Math.round(activeCalories / 8),
                recoveryScore: computeRecoveryScore({
                  sleepMinutes: 420,
                  restingHeartRate: 62,
                  activeMinutes: Math.round(activeCalories / 8),
                }),
              };
              resolve(snapshot);
            },
          );
        });
      });
    });
  }

  const hc = NativeModules.HealthConnect;
  if (!hc) {
    throw new Error(
      'Android Health Connect requires a native Android development or store build with Health Connect permissions configured.',
    );
  }
  await hc.requestPermission([
    { accessType: 'read', recordType: 'Steps' },
    { accessType: 'read', recordType: 'ActiveCaloriesBurned' },
    { accessType: 'read', recordType: 'HeartRate' },
    { accessType: 'read', recordType: 'SleepSession' },
  ]);
  const startTime = new Date(new Date().setHours(0, 0, 0, 0)).toISOString();
  const endTime = new Date().toISOString();
  const stepsRes = await hc.readRecords('Steps', {
    timeRangeFilter: { operator: 'between', startTime, endTime },
  });
  const steps = (stepsRes?.records ?? []).reduce(
    (sum: number, r: { count?: number }) => sum + (r.count ?? 0),
    0,
  );
  const snapshot: HealthSnapshot = {
    provider: 'health_connect',
    syncedAtIso: new Date().toISOString(),
    steps,
    activeCalories: Math.round(steps * 0.04),
    sleepMinutes: 0,
    restingHeartRate: 0,
    distanceKm: Number((steps * 0.00076).toFixed(2)),
    activeMinutes: Math.round(steps / 110),
    recoveryScore: computeRecoveryScore({
      sleepMinutes: 420,
      restingHeartRate: 62,
      activeMinutes: Math.round(steps / 110),
    }),
  };
  return snapshot;
}

export function generateHealthInsights(params: {
  snapshot: HealthSnapshot;
  dailyStepGoal: number;
  dailyBurnGoal: number;
  todayIntakeKcal: number;
  dailyIntakeGoal: number;
}): HealthInsight[] {
  const { snapshot, dailyStepGoal, dailyBurnGoal, todayIntakeKcal, dailyIntakeGoal } =
    params;
  const insights: HealthInsight[] = [];

  if (snapshot.sleepMinutes > 0 && snapshot.sleepMinutes < 390) {
    insights.push({
      id: 'ins-sleep-low',
      title: 'Prioritize Recovery Tonight',
      detail: `You slept ${(snapshot.sleepMinutes / 60).toFixed(1)}h. Consider swapping heavy HIIT for Yoga or Mobility today.`,
      tone: 'warning',
    });
  } else if (snapshot.sleepMinutes >= 420) {
    insights.push({
      id: 'ins-sleep-good',
      title: 'Strong Sleep Readiness',
      detail: `${(snapshot.sleepMinutes / 60).toFixed(1)}h of sleep gives you solid readiness for Strength or HRX training.`,
      tone: 'positive',
    });
  }

  const remainingSteps = Math.max(0, dailyStepGoal - snapshot.steps);
  if (remainingSteps > 0) {
    const minsWalk = Math.ceil(remainingSteps / 100);
    insights.push({
      id: 'ins-steps',
      title: `${remainingSteps.toLocaleString()} steps to daily target`,
      detail: `A brisk ${minsWalk}-minute walk closes your step ring and adds ~${Math.round(minsWalk * 4.5)} kcal active burn.`,
      tone: 'info',
    });
  } else {
    insights.push({
      id: 'ins-steps-hit',
      title: 'Daily Step Goal Reached',
      detail: `${snapshot.steps.toLocaleString()} steps logged across ${snapshot.distanceKm} km today.`,
      tone: 'positive',
    });
  }

  if (snapshot.restingHeartRate > 0) {
    insights.push({
      id: 'ins-hr',
      title: `Resting Heart Rate: ${snapshot.restingHeartRate} bpm`,
      detail:
        snapshot.restingHeartRate <= 62
          ? 'Cardiovascular recovery looks efficient. Ready for high-intensity intervals.'
          : 'Slightly elevated resting HR — stay hydrated and keep warm-ups longer.',
      tone: snapshot.restingHeartRate <= 62 ? 'positive' : 'info',
    });
  }

  const burnGap = Math.max(0, dailyBurnGoal - snapshot.activeCalories);
  const intakeGap = dailyIntakeGoal - todayIntakeKcal;
  insights.push({
    id: 'ins-energy',
    title:
      burnGap === 0
        ? 'Targeted Burn Goal Complete'
        : `${burnGap} kcal burn remaining`,
    detail:
      intakeGap >= 0
        ? `You have ${intakeGap} kcal remaining in your intake budget to stay balanced.`
        : `Intake is ${Math.abs(intakeGap)} kcal above target — add a light walk or trim evening carbs.`,
    tone: burnGap === 0 ? 'positive' : 'info',
  });

  return insights.slice(0, 4);
}
