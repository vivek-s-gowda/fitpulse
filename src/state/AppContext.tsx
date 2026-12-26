import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Alert } from 'react-native';
import { gymConfig } from '../config/gymConfig';
import {
  createInitialMessages,
  formatShortTime,
  INITIAL_ATTENDANCE,
  SEED_CLASSES,
} from '../data/seedData';
import { isLiveAiConfigured } from '../services/aiService';
import { generateFitnessCoachReply } from '../services/fitnessCoachEngine';
import {
  AuthUser,
  clearSession,
  loadSavedSession,
} from '../services/authService';
import {
  connectAndSyncFitbit,
  disconnectFitbit,
  generateHealthInsights,
  HealthInsight,
  HealthProvider,
  HealthSnapshot,
  syncNativeHealthPlatform,
} from '../services/healthService';
import {
  fetchBodyMetrics,
  fetchPersonalRecords,
  fetchRemoteBranches,
  fetchRemoteClasses,
  fetchRemoteTenantConfig,
  fetchTenantAnnouncements,
  fetchUserAttendance,
  fetchUserBookings,
  fetchUserMeals,
  fetchUserProfileAndMembership,
  fetchUserWaitlistedBookings,
  isMembershipExpired,
  RemoteBranch,
  RemoteMemberProfile,
  RemoteMembership,
  syncAttendanceToBackend,
  syncBodyMetricToBackend,
  syncBookingToBackend,
  syncHealthSnapshotToBackend,
  syncMealToBackend,
  syncPersonalRecordToBackend,
} from '../services/backendSync';
import { getSupabaseClient } from '../services/supabaseClient';
import {
  DEFAULT_NOTIFICATION_SETTINGS,
  NotificationSettings,
  registerExpoPushToken,
  scheduleSessionCompleteNotification,
  sendInstantLocalNotification,
  syncMembershipExpiryNotifications,
  syncScheduledReminders,
} from '../services/notificationService';
import {
  deleteSecureItem,
  getSecureItem,
  setSecureItem,
} from '../services/secureStorage';
import {
  AttendanceRecord,
  BodyMetricEntry,
  ChatMessage,
  getDateKey,
  GymClass,
  MealEntry,
  PersonalRecordEntry,
  TenantAnnouncement,
  ThemePreference,
  WorkoutLogEntry,
} from '../types/models';

const STORAGE_KEY = `@${gymConfig.appSlug}/state_v3`;
const GEMINI_KEY_STORE = `${gymConfig.appSlug.replace(/[^a-z0-9_-]/gi, '_')}_gemini_key`;

interface PersistedState {
  bookedClassIds: string[];
  attendance: AttendanceRecord[];
  workoutLogs: WorkoutLogEntry[];
  messages: ChatMessage[];
  meals: MealEntry[];
  dailyIntakeGoal: number;
  dailyBurnGoal: number;
  dailyStepGoal: number;
  themePreference: ThemePreference;
  healthSnapshot: HealthSnapshot | null;
  notificationSettings: NotificationSettings;
  sessionEndsAtMs?: number | null;
}

interface AppContextValue {
  hydrated: boolean;
  user: AuthUser | null;
  memberProfile: RemoteMemberProfile | null;
  membership: RemoteMembership | null;
  mustChangePassword: boolean;
  clearMustChangePassword: () => void;
  setAuthenticatedUser: (user: AuthUser) => void;
  signOut: () => Promise<void>;
  remoteBranches: RemoteBranch[];
  classes: GymClass[];
  bookedClassIds: string[];
  waitlistedClassIds: string[];
  toggleBookClass: (classId: string) => boolean;
  announcements: TenantAnnouncement[];
  bodyMetrics: BodyMetricEntry[];
  addBodyMetric: (entry: Omit<BodyMetricEntry, 'id' | 'recordedAt'>) => void;
  personalRecords: PersonalRecordEntry[];
  addPersonalRecord: (entry: Omit<PersonalRecordEntry, 'id' | 'achievedAt'>) => void;
  attendance: AttendanceRecord[];
  hasCheckedInToday: boolean;
  streakCount: number;
  sessionEndsAtMs: number | null;
  sessionRemainingSec: number;
  endWorkoutSession: () => void;
  markAttendance: (params: {
    centerId?: string;
    centerName?: string;
    source: 'qr' | 'desk';
    rawPayload?: string;
    qrWindowSlot?: number;
  }) => Promise<{ record: AttendanceRecord; synced: boolean; error?: string }>;
  workoutLogs: WorkoutLogEntry[];
  addWorkoutLog: (entry: Omit<WorkoutLogEntry, 'id' | 'loggedAtIso'>) => void;
  meals: MealEntry[];
  addMeal: (entry: Omit<MealEntry, 'id' | 'loggedAtIso'>) => MealEntry;
  deleteMeal: (mealId: string) => void;
  dailyIntakeGoal: number;
  dailyBurnGoal: number;
  dailyStepGoal: number;
  updateGoals: (intake: number, burn: number) => void;
  todayIntakeKcal: number;
  todayProteinG: number;
  todayBurnKcal: number;
  healthSnapshot: HealthSnapshot | null;
  healthInsights: HealthInsight[];
  syncHealthProvider: (provider: HealthProvider) => Promise<HealthSnapshot>;
  disconnectHealthTracker: () => Promise<void>;
  notificationSettings: NotificationSettings;
  updateNotificationSettings: (next: NotificationSettings) => Promise<{ scheduledCount: number }>;
  themePreference: ThemePreference;
  setThemePreference: (pref: ThemePreference) => void;
  geminiApiKey: string;
  setGeminiApiKey: (key: string) => Promise<void>;
  liveAiEnabled: boolean;
  messages: ChatMessage[];
  isBotTyping: boolean;
  sendChatMessage: (text: string) => Promise<void>;
  resetChat: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

function isSameCalendarDay(isoA: string, dateB: Date): boolean {
  const a = new Date(isoA);
  return (
    a.getFullYear() === dateB.getFullYear() &&
    a.getMonth() === dateB.getMonth() &&
    a.getDate() === dateB.getDate()
  );
}

function computeStreak(records: AttendanceRecord[]): number {
  if (records.length === 0) return 0;
  const dayKeys = new Set(
    records.map((r) => {
      const d = new Date(r.markedAtIso);
      return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
    }),
  );
  let streak = 0;
  const cursor = new Date();
  const todayKey = `${cursor.getFullYear()}-${cursor.getMonth()}-${cursor.getDate()}`;
  if (!dayKeys.has(todayKey)) {
    cursor.setDate(cursor.getDate() - 1);
  }
  while (true) {
    const key = `${cursor.getFullYear()}-${cursor.getMonth()}-${cursor.getDate()}`;
    if (!dayKeys.has(key)) break;
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

function buildShortcutReply(
  userText: string,
  stats: {
    streakCount: number;
    bookedCount: number;
    todayIntakeKcal: number;
    dailyIntakeGoal: number;
    todayBurnKcal: number;
    dailyBurnGoal: number;
  },
): ChatMessage | null {
  const lower = userText.toLowerCase();
  const ts = formatShortTime();
  const id = `bot-${Date.now()}`;
  const mainCenter = gymConfig.centers[0];
  const altCenter = gymConfig.centers[1] ?? mainCenter;

  if (lower.includes('show me other sports facilities around')) {
    return {
      id,
      sender: 'bot',
      text: 'Here is our closest center:',
      timestamp: ts,
      source: 'assistant',
      facilityCard: mainCenter
        ? {
            centerId: mainCenter.id,
            title: `${mainCenter.name} on ${mainCenter.address}`,
            distance: mainCenter.distance,
            priceText: mainCenter.dayPassPrice,
            amenities: mainCenter.amenities,
          }
        : undefined,
      quickReplies: ['Show me another center', 'Book me a visit in a gym'],
    };
  }

  if (lower.includes('show me another center')) {
    return {
      id,
      sender: 'bot',
      text: `Here is another ${gymConfig.gymName} location nearby:`,
      timestamp: ts,
      source: 'assistant',
      facilityCard: altCenter
        ? {
            centerId: altCenter.id,
            title: `${altCenter.name} on ${altCenter.address}`,
            distance: altCenter.distance,
            priceText: altCenter.dayPassPrice,
            amenities: altCenter.amenities,
          }
        : undefined,
      actionType: 'open_classes',
      actionLabel: 'Browse Classes',
    };
  }

  if (lower === 'scan qr to mark attendance') {
    return {
      id,
      sender: 'bot',
      text: `Your current streak is ${stats.streakCount} day${stats.streakCount === 1 ? '' : 's'}. Open the QR scanner at the front desk to check in.`,
      timestamp: ts,
      source: 'assistant',
      actionType: 'open_scanner',
      actionLabel: 'Open QR Scanner',
    };
  }

  if (lower === 'analyze a meal photo') {
    return {
      id,
      sender: 'bot',
      text: `You’ve logged ${stats.todayIntakeKcal} / ${stats.dailyIntakeGoal} kcal today. Capture or upload a meal photo in Meals for instant nutrition insights.`,
      timestamp: ts,
      source: 'assistant',
      actionType: 'open_meals',
      actionLabel: 'Open Meal Tracker',
    };
  }

  return null;
}

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [hydrated, setHydrated] = useState(false);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [memberProfile, setMemberProfile] = useState<RemoteMemberProfile | null>(null);
  const [membership, setMembership] = useState<RemoteMembership | null>(null);
  const [mustChangePassword, setMustChangePassword] = useState(false);
  const [tenantId, setTenantId] = useState<string | null>(null);
  const [remoteBranches, setRemoteBranches] = useState<RemoteBranch[]>([]);
  const [classes, setClasses] = useState<GymClass[]>(SEED_CLASSES);
  const [bookedClassIds, setBookedClassIds] = useState<string[]>([]);
  const [waitlistedClassIds, setWaitlistedClassIds] = useState<string[]>([]);
  const [announcements, setAnnouncements] = useState<TenantAnnouncement[]>([]);
  const [bodyMetrics, setBodyMetrics] = useState<BodyMetricEntry[]>([]);
  const [personalRecords, setPersonalRecords] = useState<PersonalRecordEntry[]>([]);
  const [sessionEndsAtMs, setSessionEndsAtMs] = useState<number | null>(null);
  const [sessionRemainingSec, setSessionRemainingSec] = useState(0);
  const [attendance, setAttendance] =
    useState<AttendanceRecord[]>(INITIAL_ATTENDANCE);
  const [workoutLogs, setWorkoutLogs] = useState<WorkoutLogEntry[]>([]);
  const [meals, setMeals] = useState<MealEntry[]>([]);
  const [dailyIntakeGoal, setDailyIntakeGoal] = useState<number>(
    gymConfig.defaultGoals?.dailyCalorieIntake ?? 2100,
  );
  const [dailyBurnGoal, setDailyBurnGoal] = useState<number>(
    gymConfig.defaultGoals?.dailyCalorieBurn ?? 650,
  );
  const dailyStepGoal = gymConfig.defaultGoals?.dailySteps ?? 6000;
  const [healthSnapshot, setHealthSnapshot] = useState<HealthSnapshot | null>(
    null,
  );
  const [notificationSettings, setNotificationSettings] =
    useState<NotificationSettings>(DEFAULT_NOTIFICATION_SETTINGS);
  const [themePreference, setThemePreferenceState] =
    useState<ThemePreference>('system');
  const [geminiApiKey, setGeminiApiKeyState] = useState<string>('');
  const [messages, setMessages] = useState<ChatMessage[]>(() =>
    createInitialMessages(),
  );
  const [isBotTyping, setIsBotTyping] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const [raw, savedSession, savedKey] = await Promise.all([
          AsyncStorage.getItem(STORAGE_KEY),
          loadSavedSession(),
          getSecureItem(GEMINI_KEY_STORE).catch(() => null),
        ]);

        if (savedSession) setUser(savedSession);
        if (savedKey) setGeminiApiKeyState(savedKey);

        if (raw) {
          const parsed = JSON.parse(raw) as Partial<PersistedState>;
          if (Array.isArray(parsed.bookedClassIds)) {
            setBookedClassIds(parsed.bookedClassIds);
          }
          if (Array.isArray(parsed.attendance)) {
            setAttendance(parsed.attendance);
          }
          if (Array.isArray(parsed.workoutLogs)) {
            setWorkoutLogs(parsed.workoutLogs);
          }
          if (Array.isArray(parsed.meals)) {
            setMeals(parsed.meals);
          }
          if (typeof parsed.dailyIntakeGoal === 'number') {
            setDailyIntakeGoal(parsed.dailyIntakeGoal);
          }
          if (typeof parsed.dailyBurnGoal === 'number') {
            setDailyBurnGoal(parsed.dailyBurnGoal);
          }
          if (parsed.healthSnapshot) {
            setHealthSnapshot(parsed.healthSnapshot);
          }
          if (parsed.notificationSettings) {
            setNotificationSettings({
              ...DEFAULT_NOTIFICATION_SETTINGS,
              ...parsed.notificationSettings,
            });
          }
          if (typeof parsed.sessionEndsAtMs === 'number' && parsed.sessionEndsAtMs > Date.now()) {
            setSessionEndsAtMs(parsed.sessionEndsAtMs);
            setSessionRemainingSec(
              Math.max(0, Math.ceil((parsed.sessionEndsAtMs - Date.now()) / 1000)),
            );
          }
          if (
            parsed.themePreference === 'system' ||
            parsed.themePreference === 'light' ||
            parsed.themePreference === 'dark'
          ) {
            setThemePreferenceState(parsed.themePreference);
          }
          if (Array.isArray(parsed.messages) && parsed.messages.length > 0) {
            setMessages(parsed.messages);
          }
        }
      } catch {
        // Keep clean initial state
      } finally {
        setHydrated(true);
      }
    })();
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    const payload: PersistedState = {
      bookedClassIds,
      attendance,
      workoutLogs,
      messages,
      meals,
      dailyIntakeGoal,
      dailyBurnGoal,
      dailyStepGoal,
      themePreference,
      healthSnapshot,
      notificationSettings,
      sessionEndsAtMs,
    };
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(payload)).catch(() => {});
  }, [
    hydrated,
    bookedClassIds,
    attendance,
    workoutLogs,
    messages,
    meals,
    dailyIntakeGoal,
    dailyBurnGoal,
    dailyStepGoal,
    themePreference,
    healthSnapshot,
    notificationSettings,
    sessionEndsAtMs,
  ]);

  useEffect(() => {
    if (!sessionEndsAtMs) {
      setSessionRemainingSec(0);
      return;
    }
    const tick = () => {
      const left = Math.max(0, Math.ceil((sessionEndsAtMs - Date.now()) / 1000));
      setSessionRemainingSec(left);
      if (left <= 0) {
        setSessionEndsAtMs(null);
      }
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [sessionEndsAtMs]);

  const endWorkoutSession = useCallback(() => {
    setSessionEndsAtMs(null);
    setSessionRemainingSec(0);
  }, []);

  const setGeminiApiKey = useCallback(async (key: string) => {
    const trimmed = key.trim();
    setGeminiApiKeyState(trimmed);
    if (trimmed) {
      await setSecureItem(GEMINI_KEY_STORE, trimmed);
    } else {
      await deleteSecureItem(GEMINI_KEY_STORE);
    }
  }, []);

  const signOut = useCallback(async () => {
    await clearSession();
    setUser(null);
    setMemberProfile(null);
    setMembership(null);
    setMustChangePassword(false);
    setAttendance([]);
    setBookedClassIds([]);
    setWaitlistedClassIds([]);
    setMeals([]);
    setWorkoutLogs([]);
    setBodyMetrics([]);
    setPersonalRecords([]);
    setHealthSnapshot(null);
    setSessionEndsAtMs(null);
    setSessionRemainingSec(0);
    setMessages(createInitialMessages());
    AsyncStorage.removeItem(STORAGE_KEY).catch(() => {});
  }, []);

  const clearMustChangePassword = useCallback(() => {
    setMustChangePassword(false);
  }, []);

  // Load real profile, membership status, expiry & password rotation flag
  useEffect(() => {
    if (!user) {
      setMemberProfile(null);
      setMembership(null);
      setMustChangePassword(false);
      return;
    }
    const sb = getSupabaseClient();
    if (!sb) return;
    fetchUserProfileAndMembership(user.id)
      .then(({ profile, membership: mem }) => {
        if (isMembershipExpired(mem, profile?.role)) {
          signOut().catch(() => {});
          Alert.alert(
            'Membership Expired',
            `Your ${mem?.planName ?? 'gym'} plan expired on ${mem?.expiresAt ?? 'a previous date'}. Please renew at the front desk (${gymConfig.supportPhone}) to continue.`,
          );
          return;
        }
        setMemberProfile(profile);
        setMembership(mem);
        if (profile?.dailyIntakeGoal) setDailyIntakeGoal(profile.dailyIntakeGoal);
        if (profile?.dailyBurnGoal) setDailyBurnGoal(profile.dailyBurnGoal);
        syncMembershipExpiryNotifications(mem).catch(() => {});
      })
      .catch(() => {});
    sb.from('profiles')
      .select('must_change_password')
      .eq('id', user.id)
      .maybeSingle()
      .then(({ data }) => {
        if (data?.must_change_password === true) {
          setMustChangePassword(true);
        }
      });
  }, [user]);

  const toggleBookClass = useCallback(
    (classId: string) => {
      const cls = classes.find((c) => c.id === classId);
      const isBooked = bookedClassIds.includes(classId);
      const isWaitlisted = waitlistedClassIds.includes(classId);

      if (isBooked) {
        setBookedClassIds((prev) => prev.filter((id) => id !== classId));
        if (user && tenantId) {
          syncBookingToBackend({
            tenantId,
            userId: user.id,
            classId,
            booked: false,
            status: 'cancelled',
          }).catch(() => {});
        }
        return false;
      }

      if (isWaitlisted) {
        setWaitlistedClassIds((prev) => prev.filter((id) => id !== classId));
        if (user && tenantId) {
          syncBookingToBackend({
            tenantId,
            userId: user.id,
            classId,
            booked: false,
            status: 'cancelled',
          }).catch(() => {});
        }
        return false;
      }

      const shouldWaitlist = Boolean(cls && cls.spotsLeft <= 0);
      if (shouldWaitlist) {
        setWaitlistedClassIds((prev) => [...prev, classId]);
        if (user && tenantId) {
          syncBookingToBackend({
            tenantId,
            userId: user.id,
            classId,
            booked: false,
            status: 'waitlisted',
          }).catch(() => {});
        }
        if (cls && notificationSettings.classReminderEnabled) {
          sendInstantLocalNotification({
            title: `Joined Waitlist: ${cls.title}`,
            body: `You'll be auto-promoted when a spot opens up.`,
          }).catch(() => {});
        }
        return true;
      }

      setBookedClassIds((prev) => [...prev, classId]);
      if (user && tenantId) {
        syncBookingToBackend({
          tenantId,
          userId: user.id,
          classId,
          booked: true,
          status: 'booked',
        }).catch(() => {});
      }
      if (cls && notificationSettings.classReminderEnabled) {
        sendInstantLocalNotification({
          title: `Class Booked: ${cls.title}`,
          body: `${cls.timeLabel} at ${cls.centerName} with ${cls.instructor}.`,
        }).catch(() => {});
      }
      return true;
    },
    [
      classes,
      bookedClassIds,
      waitlistedClassIds,
      user,
      tenantId,
      notificationSettings.classReminderEnabled,
    ],
  );

  // Bootstrap remote tenant ID + branches + live classes + member records
  useEffect(() => {
    fetchRemoteTenantConfig(gymConfig.appSlug)
      .then(async (t) => {
        if (!t?.id) return;
        setTenantId(t.id);
        const branchRows = await fetchRemoteBranches(t.id);
        setRemoteBranches(branchRows);
        const remoteClasses = await fetchRemoteClasses(t.id, branchRows);
        if (remoteClasses.length > 0) {
          setClasses(remoteClasses);
        }
      })
      .catch(() => {});
  }, [user]);

  useEffect(() => {
    if (!user || !tenantId) return;
    const sb = getSupabaseClient();
    fetchUserAttendance(user.id, remoteBranches)
      .then((rows) => {
        if (rows.length > 0) setAttendance(rows);
      })
      .catch(() => {});
    fetchUserBookings(user.id)
      .then((ids) => {
        setBookedClassIds(ids);
      })
      .catch(() => {});
    fetchUserWaitlistedBookings(user.id)
      .then((ids) => {
        setWaitlistedClassIds(ids);
      })
      .catch(() => {});
    fetchTenantAnnouncements(tenantId)
      .then((rows) => {
        setAnnouncements(rows);
      })
      .catch(() => {});
    fetchBodyMetrics(user.id)
      .then((rows) => {
        setBodyMetrics(rows);
      })
      .catch(() => {});
    fetchPersonalRecords(user.id)
      .then((rows) => {
        setPersonalRecords(rows);
      })
      .catch(() => {});
    fetchUserMeals(user.id)
      .then((rows) => {
        if (rows.length > 0) setMeals(rows);
      })
      .catch(() => {});
    registerExpoPushToken()
      .then((token) => {
        if (sb && token) {
          sb.from('profiles')
            .update({ expo_push_token: token })
            .eq('id', user.id)
            .then(() => {});
        }
      })
      .catch(() => {});

    if (!sb) return;
    const ch = sb
      .channel('mobile-live-classes-bookings')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'classes' },
        () => {
          fetchRemoteClasses(tenantId, remoteBranches)
            .then((rows) => setClasses(rows))
            .catch(() => {});
        },
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'bookings' },
        () => {
          fetchRemoteClasses(tenantId, remoteBranches)
            .then((rows) => setClasses(rows))
            .catch(() => {});
          fetchUserBookings(user.id)
            .then((ids) => setBookedClassIds(ids))
            .catch(() => {});
          fetchUserWaitlistedBookings(user.id)
            .then((ids) => setWaitlistedClassIds(ids))
            .catch(() => {});
        },
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'notification_broadcasts' },
        () => {
          fetchTenantAnnouncements(tenantId)
            .then((rows) => setAnnouncements(rows))
            .catch(() => {});
        },
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'memberships',
          filter: `user_id=eq.${user.id}`,
        },
        () => {
          fetchUserProfileAndMembership(user.id)
            .then(({ profile, membership: mem }) => {
              if (isMembershipExpired(mem, profile?.role)) {
                signOut().catch(() => {});
                Alert.alert(
                  'Membership Expired',
                  `Your ${mem?.planName ?? 'gym'} plan expired on ${mem?.expiresAt ?? 'a previous date'}. Please renew at the front desk to continue.`,
                );
                return;
              }
              setMembership(mem);
              syncMembershipExpiryNotifications(mem).catch(() => {});
            })
            .catch(() => {});
        },
      )
      .subscribe();
    return () => {
      sb.removeChannel(ch);
    };
  }, [user, tenantId, remoteBranches]);

  const markAttendance = useCallback(
    async ({
      centerId,
      centerName,
      source,
      rawPayload,
      qrWindowSlot,
    }: {
      centerId?: string;
      centerName?: string;
      source: 'qr' | 'desk';
      rawPayload?: string;
      qrWindowSlot?: number;
    }): Promise<{ record: AttendanceRecord; synced: boolean; error?: string }> => {
      if (!user) {
        throw new Error('Sign in is required before marking attendance.');
      }

      const isStaff =
        memberProfile?.role &&
        ['owner', 'super_admin', 'staff'].includes(memberProfile.role);
      if (!isStaff) {
        if (isMembershipExpired(membership, memberProfile?.role)) {
          return {
            record: {
              id: `att-blocked-${Date.now()}`,
              centerId: centerId ?? 'center-main',
              centerName: centerName ?? gymConfig.gymName,
              markedAtIso: new Date().toISOString(),
              source,
            },
            synced: false,
            error: `Your ${membership?.planName ?? 'membership'} plan expired on ${membership?.expiresAt ?? 'a previous date'}. Please renew your plan at the front desk to mark attendance.`,
          };
        }
        if (!membership || membership.status !== 'active') {
          return {
            record: {
              id: `att-blocked-${Date.now()}`,
              centerId: centerId ?? 'center-main',
              centerName: centerName ?? gymConfig.gymName,
              markedAtIso: new Date().toISOString(),
              source,
            },
            synced: false,
            error:
              membership?.status === 'frozen'
                ? 'Your membership is currently frozen. Please reactivate at the front desk to mark attendance.'
                : 'No active membership plan found. Please activate or renew your plan at the front desk to mark attendance.',
          };
        }
      }

      const matchedBranch = remoteBranches.find(
        (b) => b.id === centerId || b.code === centerId,
      );
      const fallbackCenter = gymConfig.centers[0];
      const record: AttendanceRecord = {
        id: `att-${Date.now()}`,
        centerId:
          matchedBranch?.code ??
          centerId ??
          fallbackCenter?.id ??
          'center-main',
        centerName:
          matchedBranch?.name ??
          centerName ??
          fallbackCenter?.name ??
          gymConfig.gymName,
        markedAtIso: new Date().toISOString(),
        source,
        rawPayload,
      };

      let synced = false;
      let syncError: string | undefined;

      if (tenantId) {
        const res = await syncAttendanceToBackend({
          tenantId,
          userId: user.id,
          record,
          branches: remoteBranches,
          qrWindowSlot,
        });
        if (res.error) {
          syncError = res.error;
        } else {
          synced = true;
        }
      } else {
        syncError = 'Gym tenant not loaded yet. Check your internet connection.';
      }

      if (syncError) {
        return { record, synced: false, error: syncError };
      }

      const endsAt = Date.now() + 3600 * 1000;
      setSessionEndsAtMs(endsAt);
      setSessionRemainingSec(3600);
      setAttendance((prev) => [record, ...prev]);
      sendInstantLocalNotification({
        title: `Checked in at ${record.centerName}`,
        body: 'Your 1-hour workout session timer has started.',
      }).catch(() => {});
      scheduleSessionCompleteNotification(endsAt, record.centerName).catch(() => {});
      return { record, synced };
    },
    [user, tenantId, remoteBranches, membership, memberProfile],
  );

  const addWorkoutLog = useCallback(
    (entry: Omit<WorkoutLogEntry, 'id' | 'loggedAtIso'>) => {
      const newEntry: WorkoutLogEntry = {
        ...entry,
        id: `log-${Date.now()}`,
        loggedAtIso: new Date().toISOString(),
      };
      setWorkoutLogs((prev) => [newEntry, ...prev]);
    },
    [],
  );

  const addBodyMetric = useCallback(
    (entry: Omit<BodyMetricEntry, 'id' | 'recordedAt'>) => {
      const next: BodyMetricEntry = {
        ...entry,
        id: `bm-${Date.now()}`,
        recordedAt: getDateKey(new Date()),
      };
      setBodyMetrics((prev) => [next, ...prev]);
      if (user && tenantId) {
        syncBodyMetricToBackend({
          tenantId,
          userId: user.id,
          entry: next,
        }).catch(() => {});
      }
    },
    [user, tenantId],
  );

  const addPersonalRecord = useCallback(
    (entry: Omit<PersonalRecordEntry, 'id' | 'achievedAt'>) => {
      const next: PersonalRecordEntry = {
        ...entry,
        id: `pr-${Date.now()}`,
        achievedAt: getDateKey(new Date()),
      };
      setPersonalRecords((prev) => [next, ...prev]);
      if (user && tenantId) {
        syncPersonalRecordToBackend({
          tenantId,
          userId: user.id,
          entry: next,
        }).catch(() => {});
      }
    },
    [user, tenantId],
  );

  const addMeal = useCallback(
    (entry: Omit<MealEntry, 'id' | 'loggedAtIso'>) => {
      const newMeal: MealEntry = {
        ...entry,
        id: `meal-${Date.now()}`,
        loggedAtIso: new Date().toISOString(),
      };
      setMeals((prev) => [newMeal, ...prev]);
      if (user && tenantId) {
        syncMealToBackend({ tenantId, userId: user.id, meal: newMeal }).catch(() => {});
      }
      return newMeal;
    },
    [user, tenantId],
  );

  const deleteMeal = useCallback((mealId: string) => {
    setMeals((prev) => prev.filter((m) => m.id !== mealId));
  }, []);

  const updateGoals = useCallback((intake: number, burn: number) => {
    setDailyIntakeGoal(Math.max(800, Math.min(8000, Math.round(intake))));
    setDailyBurnGoal(Math.max(100, Math.min(3500, Math.round(burn))));
  }, []);

  const syncHealthProvider = useCallback(
    async (provider: HealthProvider) => {
      const snapshot =
        provider === 'fitbit'
          ? await connectAndSyncFitbit()
          : await syncNativeHealthPlatform(provider);
      setHealthSnapshot(snapshot);
      if (user && tenantId) {
        syncHealthSnapshotToBackend({
          tenantId,
          userId: user.id,
          snapshot,
        }).catch(() => {});
      }
      return snapshot;
    },
    [user, tenantId],
  );

  const disconnectHealthTracker = useCallback(async () => {
    await disconnectFitbit();
    setHealthSnapshot(null);
  }, []);

  const updateNotificationSettings = useCallback(
    async (next: NotificationSettings) => {
      setNotificationSettings(next);
      return syncScheduledReminders(next, membership);
    },
    [membership],
  );

  const streakCount = useMemo(() => computeStreak(attendance), [attendance]);

  const hasCheckedInToday = useMemo(
    () => attendance.some((r) => isSameCalendarDay(r.markedAtIso, new Date())),
    [attendance],
  );

  const todayKey = getDateKey(new Date());
  const todayMeals = useMemo(
    () => meals.filter((m) => m.dateKey === todayKey),
    [meals, todayKey],
  );
  const todayIntakeKcal = useMemo(
    () => todayMeals.reduce((acc, m) => acc + m.calories, 0),
    [todayMeals],
  );
  const todayProteinG = useMemo(
    () => todayMeals.reduce((acc, m) => acc + m.proteinG, 0),
    [todayMeals],
  );
  const todayBurnKcal = useMemo(() => {
    if (healthSnapshot && isSameCalendarDay(healthSnapshot.syncedAtIso, new Date())) {
      return healthSnapshot.activeCalories;
    }
    const workoutLogsToday = workoutLogs.filter((l) =>
      isSameCalendarDay(l.loggedAtIso, new Date()),
    );
    return workoutLogsToday.length * 65 + (hasCheckedInToday ? 280 : 0);
  }, [healthSnapshot, workoutLogs, hasCheckedInToday]);

  const healthInsights = useMemo<HealthInsight[]>(() => {
    if (!healthSnapshot) return [];
    return generateHealthInsights({
      snapshot: healthSnapshot,
      dailyStepGoal,
      dailyBurnGoal,
      todayIntakeKcal,
      dailyIntakeGoal,
    });
  }, [
    healthSnapshot,
    dailyStepGoal,
    dailyBurnGoal,
    todayIntakeKcal,
    dailyIntakeGoal,
  ]);

  const liveAiEnabled = useMemo(
    () => isLiveAiConfigured(geminiApiKey),
    [geminiApiKey],
  );

  const sendChatMessage = useCallback(
    async (text: string) => {
      const trimmed = text.trim();
      if (!trimmed) return;
      const userMsg: ChatMessage = {
        id: `user-${Date.now()}`,
        sender: 'user',
        text: trimmed,
        timestamp: formatShortTime(),
      };
      setMessages((prev) => [...prev, userMsg]);

      const shortcut = buildShortcutReply(trimmed, {
        streakCount,
        bookedCount: bookedClassIds.length,
        todayIntakeKcal,
        dailyIntakeGoal,
        todayBurnKcal,
        dailyBurnGoal,
      });
      if (shortcut) {
        setMessages((prev) => [...prev, shortcut]);
        return;
      }

      // Fast, reliable built-in Fitness Coach chatbot (works offline with zero API errors)
      const coachReply = generateFitnessCoachReply(trimmed, {
        memberName: memberProfile?.fullName || user?.displayName,
        streakCount,
        attendance,
        classes,
        bookedClassIds,
        branches: remoteBranches,
        todayIntakeKcal,
        dailyIntakeGoal,
        todayBurnKcal,
        dailyBurnGoal,
        todayProteinG,
        proteinGoal: gymConfig.defaultGoals?.dailyProteinGrams ?? 130,
        recentMealNames: todayMeals.slice(0, 5).map((m) => m.dishName),
        healthSnapshot,
      });

      setMessages((prev) => [
        ...prev,
        {
          id: `bot-coach-${Date.now()}`,
          sender: 'bot',
          text: coachReply.text,
          timestamp: formatShortTime(),
          source: 'assistant',
          quickReplies: coachReply.quickReplies,
          facilityCard: coachReply.facilityCard,
          actionType: coachReply.actionType,
          actionLabel: coachReply.actionLabel,
        },
      ]);
    },
    [
      memberProfile,
      user,
      attendance,
      classes,
      remoteBranches,
      streakCount,
      bookedClassIds,
      todayIntakeKcal,
      dailyIntakeGoal,
      todayBurnKcal,
      dailyBurnGoal,
      todayProteinG,
      todayMeals,
      healthSnapshot,
    ],
  );

  const resetChat = useCallback(() => {
    setMessages(createInitialMessages());
  }, []);

  const value = useMemo<AppContextValue>(
    () => ({
      hydrated,
      user,
      memberProfile,
      membership,
      mustChangePassword,
      clearMustChangePassword,
      setAuthenticatedUser: setUser,
      signOut,
      remoteBranches,
      classes,
      bookedClassIds,
      waitlistedClassIds,
      toggleBookClass,
      announcements,
      bodyMetrics,
      addBodyMetric,
      personalRecords,
      addPersonalRecord,
      attendance,
      hasCheckedInToday,
      streakCount,
      sessionEndsAtMs,
      sessionRemainingSec,
      endWorkoutSession,
      markAttendance,
      workoutLogs,
      addWorkoutLog,
      meals,
      addMeal,
      deleteMeal,
      dailyIntakeGoal,
      dailyBurnGoal,
      dailyStepGoal,
      updateGoals,
      todayIntakeKcal,
      todayProteinG,
      todayBurnKcal,
      healthSnapshot,
      healthInsights,
      syncHealthProvider,
      disconnectHealthTracker,
      notificationSettings,
      updateNotificationSettings,
      themePreference,
      setThemePreference: setThemePreferenceState,
      geminiApiKey,
      setGeminiApiKey,
      liveAiEnabled,
      messages,
      isBotTyping,
      sendChatMessage,
      resetChat,
    }),
    [
      hydrated,
      user,
      memberProfile,
      membership,
      mustChangePassword,
      clearMustChangePassword,
      signOut,
      remoteBranches,
      classes,
      bookedClassIds,
      waitlistedClassIds,
      toggleBookClass,
      announcements,
      bodyMetrics,
      addBodyMetric,
      personalRecords,
      addPersonalRecord,
      attendance,
      hasCheckedInToday,
      streakCount,
      sessionEndsAtMs,
      sessionRemainingSec,
      endWorkoutSession,
      markAttendance,
      workoutLogs,
      addWorkoutLog,
      meals,
      addMeal,
      deleteMeal,
      dailyIntakeGoal,
      dailyBurnGoal,
      dailyStepGoal,
      updateGoals,
      todayIntakeKcal,
      todayProteinG,
      todayBurnKcal,
      healthSnapshot,
      healthInsights,
      syncHealthProvider,
      disconnectHealthTracker,
      notificationSettings,
      updateNotificationSettings,
      themePreference,
      geminiApiKey,
      setGeminiApiKey,
      liveAiEnabled,
      messages,
      isBotTyping,
      sendChatMessage,
      resetChat,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
