import {
  AttendanceRecord,
  BodyMetricEntry,
  GymClass,
  MealEntry,
  PersonalRecordEntry,
  TenantAnnouncement,
} from '../types/models';
import { HealthSnapshot } from './healthService';
import { getSupabaseClient } from './supabaseClient';

export interface RemoteTenantConfig {
  id: string;
  slug: string;
  app_name: string;
  gym_name: string;
  bot_name: string;
  tagline: string;
  qr_prefix: string;
  brand_colors: {
    primary: string;
    primaryDark: string;
    primarySoft: string;
    primaryPill: string;
    inkDark: string;
  };
  default_goals?: {
    dailyCalorieIntake: number;
    dailyCalorieBurn: number;
    dailyProteinGrams: number;
    dailySteps: number;
  };
}

export interface RemoteBranch {
  id: string; // Postgres UUID
  code: string; // e.g. 'center-main'
  name: string;
  address: string;
  hours: string;
  distance_label: string | null;
  rating: number | null;
  day_pass_price: string | null;
  amenities: string[];
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function resolveBranchUuid(
  centerIdOrCode: string,
  branches: RemoteBranch[],
): string | null {
  if (UUID_REGEX.test(centerIdOrCode)) return centerIdOrCode;
  const matched = branches.find((b) => b.code === centerIdOrCode);
  return matched?.id ?? branches[0]?.id ?? null;
}

export interface RemoteMemberProfile {
  id: string;
  fullName: string;
  memberCode: string;
  role: string;
  email?: string;
  phoneNumber?: string;
  dailyIntakeGoal?: number;
  dailyBurnGoal?: number;
  dailyStepGoal?: number;
}

export interface RemoteMembership {
  id: string;
  planName: string;
  status: 'active' | 'frozen' | 'expired' | 'cancelled';
  startsAt: string;
  expiresAt: string;
}

export function getLocalTodayYmd(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getMembershipDaysRemaining(expiresAt: string): number {
  const parts = expiresAt.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return 0;
  const expiryLocal = new Date(parts[0], parts[1] - 1, parts[2]);
  const now = new Date();
  const todayLocal = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((expiryLocal.getTime() - todayLocal.getTime()) / 86400000);
}

export function isMembershipExpired(
  membership: RemoteMembership | null,
  role?: string,
): boolean {
  if (role && ['owner', 'super_admin', 'staff'].includes(role)) {
    return false;
  }
  if (!membership) return false;
  if (membership.status === 'expired') return true;
  return getMembershipDaysRemaining(membership.expiresAt) < 0;
}

export async function verifyMembershipForLogin(userId: string): Promise<{
  allowed: boolean;
  reason?: string;
  membership: RemoteMembership | null;
}> {
  const { profile, membership } = await fetchUserProfileAndMembership(userId);
  if (isMembershipExpired(membership, profile?.role)) {
    return {
      allowed: false,
      membership,
      reason: `Your ${membership?.planName ?? 'gym'} plan expired on ${membership?.expiresAt ?? 'a previous date'}. Please renew your membership at the front desk to sign in.`,
    };
  }
  return { allowed: true, membership };
}

export async function fetchUserProfileAndMembership(userId: string): Promise<{
  profile: RemoteMemberProfile | null;
  membership: RemoteMembership | null;
}> {
  const sb = getSupabaseClient();
  if (!sb) return { profile: null, membership: null };

  const [{ data: pData }, { data: mData }] = await Promise.all([
    sb
      .from('profiles')
      .select(
        'id, full_name, member_code, role, email, phone_number, daily_intake_goal, daily_burn_goal, daily_step_goal',
      )
      .eq('id', userId)
      .maybeSingle(),
    sb
      .from('memberships')
      .select('id, plan_name, status, starts_at, expires_at')
      .eq('user_id', userId)
      .order('expires_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  return {
    profile: pData
      ? {
          id: String(pData.id),
          fullName: String(pData.full_name || ''),
          memberCode: String(pData.member_code || ''),
          role: String(pData.role || 'member'),
          email: pData.email ? String(pData.email) : undefined,
          phoneNumber: pData.phone_number ? String(pData.phone_number) : undefined,
          dailyIntakeGoal:
            typeof pData.daily_intake_goal === 'number'
              ? pData.daily_intake_goal
              : undefined,
          dailyBurnGoal:
            typeof pData.daily_burn_goal === 'number'
              ? pData.daily_burn_goal
              : undefined,
          dailyStepGoal:
            typeof pData.daily_step_goal === 'number'
              ? pData.daily_step_goal
              : undefined,
        }
      : null,
    membership: mData
      ? {
          id: String(mData.id),
          planName: String(mData.plan_name),
          status: mData.status as RemoteMembership['status'],
          startsAt: String(mData.starts_at),
          expiresAt: String(mData.expires_at),
        }
      : null,
  };
}

export async function fetchRemoteTenantConfig(
  slug: string,
): Promise<RemoteTenantConfig | null> {
  const sb = getSupabaseClient();
  if (!sb) return null;
  const { data, error } = await sb
    .from('tenants')
    .select(
      'id, slug, app_name, gym_name, bot_name, tagline, qr_prefix, brand_colors, default_goals',
    )
    .eq('slug', slug)
    .maybeSingle();
  if (error || !data) return null;
  return data as RemoteTenantConfig;
}

export async function fetchRemoteBranches(
  tenantId: string,
): Promise<RemoteBranch[]> {
  const sb = getSupabaseClient();
  if (!sb) return [];
  const { data, error } = await sb
    .from('branches')
    .select(
      'id, code, name, address, hours, distance_label, rating, day_pass_price, amenities',
    )
    .eq('tenant_id', tenantId)
    .order('created_at', { ascending: true });
  if (error || !data) return [];
  return data as RemoteBranch[];
}

export async function fetchRemoteClasses(
  tenantId: string,
  branches: RemoteBranch[],
): Promise<GymClass[]> {
  const sb = getSupabaseClient();
  if (!sb) return [];
  const [{ data, error }, { data: bookingRows }] = await Promise.all([
    sb
      .from('classes')
      .select(
        'id, branch_id, title, category, trainer_name, intensity, starts_at, duration_min, capacity, calories_est, is_cancelled',
      )
      .eq('tenant_id', tenantId)
      .eq('is_cancelled', false)
      .order('starts_at', { ascending: true }),
    sb
      .from('bookings')
      .select('class_id, status')
      .eq('tenant_id', tenantId)
      .eq('status', 'booked'),
  ]);
  if (error || !data) return [];

  const bookedCountMap = new Map<string, number>();
  (bookingRows ?? []).forEach((b) => {
    const cid = String(b.class_id);
    bookedCountMap.set(cid, (bookedCountMap.get(cid) ?? 0) + 1);
  });

  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  return data.map((row, idx) => {
    const dt = new Date(String(row.starts_at));
    const branch = branches.find((b) => b.id === row.branch_id);
    const cat = String(row.category || 'Strength');
    const capacity = Number(row.capacity) || 20;
    const bookedCount = bookedCountMap.get(String(row.id)) ?? 0;
    return {
      id: String(row.id),
      title: String(row.title),
      category: (['Strength', 'HRX', 'Yoga', 'Boxing', 'Dance', 'HIIT'].includes(cat)
        ? cat
        : 'Strength') as GymClass['category'],
      chipLabel: cat.toUpperCase(),
      dayKey: days[dt.getDay()],
      timeLabel: dt.toLocaleString('en-US', {
        weekday: 'short',
        hour: 'numeric',
        minute: '2-digit',
      }),
      durationMin: Number(row.duration_min) || 50,
      instructor: String(row.trainer_name || 'Coach'),
      centerId: branch?.code ?? String(row.branch_id),
      centerName: branch?.name ?? 'Main Center',
      intensity: (row.intensity === 'Low' || row.intensity === 'High'
        ? row.intensity
        : 'Medium') as GymClass['intensity'],
      spotsLeft: Math.max(0, capacity - bookedCount),
      caloriesEst: Number(row.calories_est) || 400,
      cardTheme: idx % 2 === 0 ? 'lavender' : 'cream',
      illustration: idx % 2 === 0 ? 'treadmill' : 'pushups',
    };
  });
}

export async function fetchUserBookings(userId: string): Promise<string[]> {
  const sb = getSupabaseClient();
  if (!sb) return [];
  const { data, error } = await sb
    .from('bookings')
    .select('class_id')
    .eq('user_id', userId)
    .eq('status', 'booked');
  if (error || !data) return [];
  return data.map((r) => String(r.class_id));
}

export async function fetchUserWaitlistedBookings(userId: string): Promise<string[]> {
  const sb = getSupabaseClient();
  if (!sb) return [];
  const { data, error } = await sb
    .from('bookings')
    .select('class_id')
    .eq('user_id', userId)
    .eq('status', 'waitlisted');
  if (error || !data) return [];
  return data.map((r) => String(r.class_id));
}

export async function syncBookingToBackend(params: {
  tenantId: string;
  userId: string;
  classId: string;
  booked: boolean;
  status?: 'booked' | 'waitlisted' | 'cancelled';
}): Promise<{ error?: string }> {
  const sb = getSupabaseClient();
  if (!sb || !UUID_REGEX.test(params.classId)) return {};
  const nextStatus = params.status ?? (params.booked ? 'booked' : 'cancelled');
  const { error } = await sb.from('bookings').upsert(
    {
      tenant_id: params.tenantId,
      user_id: params.userId,
      class_id: params.classId,
      status: nextStatus,
      booked_at: new Date().toISOString(),
    },
    { onConflict: 'class_id,user_id' },
  );
  return error ? { error: error.message } : {};
}

export async function fetchTenantAnnouncements(
  tenantId: string,
): Promise<TenantAnnouncement[]> {
  const sb = getSupabaseClient();
  if (!sb) return [];
  const { data, error } = await sb
    .from('notification_broadcasts')
    .select('id, audience, title, body, created_at')
    .eq('tenant_id', tenantId)
    .order('created_at', { ascending: false })
    .limit(20);
  if (error || !data) return [];
  return data.map((b) => ({
    id: String(b.id),
    audience: String(b.audience),
    title: String(b.title),
    body: String(b.body),
    createdAtIso: String(b.created_at),
  }));
}

export async function fetchBodyMetrics(userId: string): Promise<BodyMetricEntry[]> {
  const sb = getSupabaseClient();
  if (!sb) return [];
  const { data, error } = await sb
    .from('body_metrics')
    .select('id, weight_kg, body_fat_pct, waist_cm, chest_cm, arm_cm, recorded_at')
    .eq('user_id', userId)
    .order('recorded_at', { ascending: false })
    .limit(30);
  if (error || !data) return [];
  return data.map((m) => ({
    id: String(m.id),
    weightKg: typeof m.weight_kg === 'number' ? m.weight_kg : undefined,
    bodyFatPct: typeof m.body_fat_pct === 'number' ? m.body_fat_pct : undefined,
    waistCm: typeof m.waist_cm === 'number' ? m.waist_cm : undefined,
    chestCm: typeof m.chest_cm === 'number' ? m.chest_cm : undefined,
    armCm: typeof m.arm_cm === 'number' ? m.arm_cm : undefined,
    recordedAt: String(m.recorded_at),
  }));
}

export async function syncBodyMetricToBackend(params: {
  tenantId: string;
  userId: string;
  entry: BodyMetricEntry;
}): Promise<void> {
  const sb = getSupabaseClient();
  if (!sb) return;
  await sb.from('body_metrics').insert({
    tenant_id: params.tenantId,
    user_id: params.userId,
    weight_kg: params.entry.weightKg ?? null,
    body_fat_pct: params.entry.bodyFatPct ?? null,
    waist_cm: params.entry.waistCm ?? null,
    chest_cm: params.entry.chestCm ?? null,
    arm_cm: params.entry.armCm ?? null,
    recorded_at: params.entry.recordedAt,
  });
}

export async function fetchPersonalRecords(
  userId: string,
): Promise<PersonalRecordEntry[]> {
  const sb = getSupabaseClient();
  if (!sb) return [];
  const { data, error } = await sb
    .from('personal_records')
    .select('id, exercise_name, weight_kg, reps, achieved_at')
    .eq('user_id', userId)
    .order('achieved_at', { ascending: false })
    .limit(30);
  if (error || !data) return [];
  return data.map((r) => ({
    id: String(r.id),
    exerciseName: String(r.exercise_name),
    weightKg: Number(r.weight_kg) || 0,
    reps: Number(r.reps) || 1,
    achievedAt: String(r.achieved_at),
  }));
}

export async function syncPersonalRecordToBackend(params: {
  tenantId: string;
  userId: string;
  entry: PersonalRecordEntry;
}): Promise<void> {
  const sb = getSupabaseClient();
  if (!sb) return;
  await sb.from('personal_records').insert({
    tenant_id: params.tenantId,
    user_id: params.userId,
    exercise_name: params.entry.exerciseName,
    weight_kg: params.entry.weightKg,
    reps: params.entry.reps,
    achieved_at: params.entry.achievedAt,
  });
}

export async function fetchUserAttendance(
  userId: string,
  branches: RemoteBranch[],
): Promise<AttendanceRecord[]> {
  const sb = getSupabaseClient();
  if (!sb) return [];
  const { data, error } = await sb
    .from('attendance')
    .select('id, branch_id, source, checked_in_at')
    .eq('user_id', userId)
    .order('checked_in_at', { ascending: false })
    .limit(50);
  if (error || !data) return [];
  return data.map((r) => {
    const branch = branches.find((b) => b.id === r.branch_id);
    return {
      id: String(r.id),
      centerId: branch?.code ?? String(r.branch_id),
      centerName: branch?.name ?? 'Main Center',
      markedAtIso: String(r.checked_in_at),
      source: r.source === 'desk' ? 'desk' : 'qr',
    };
  });
}

export async function fetchUserMeals(userId: string): Promise<MealEntry[]> {
  const sb = getSupabaseClient();
  if (!sb) return [];
  const { data, error } = await sb
    .from('meals')
    .select(
      'id, date_key, meal_type, dish_name, calories, protein_g, carbs_g, fat_g, fiber_g, health_score, detected_items, insights, logged_at',
    )
    .eq('user_id', userId)
    .order('logged_at', { ascending: false })
    .limit(60);
  if (error || !data) return [];
  return data.map((m) => ({
    id: String(m.id),
    dateKey: String(m.date_key),
    mealType: m.meal_type as MealEntry['mealType'],
    dishName: String(m.dish_name),
    calories: Number(m.calories) || 0,
    proteinG: Number(m.protein_g) || 0,
    carbsG: Number(m.carbs_g) || 0,
    fatG: Number(m.fat_g) || 0,
    fiberG: Number(m.fiber_g) || 0,
    healthScore: Number(m.health_score) || 7,
    detectedItems: Array.isArray(m.detected_items) ? m.detected_items.map(String) : [],
    insights: Array.isArray(m.insights) ? m.insights.map(String) : [],
    source: 'gemini',
    loggedAtIso: String(m.logged_at),
  }));
}

export async function syncAttendanceToBackend(params: {
  tenantId: string;
  userId: string;
  record: AttendanceRecord;
  branches: RemoteBranch[];
  qrWindowSlot?: number;
}): Promise<{ error?: string }> {
  const sb = getSupabaseClient();
  if (!sb) return {};
  const branchUuid = resolveBranchUuid(params.record.centerId, params.branches);
  if (!branchUuid) {
    return { error: 'Branch not found in Supabase.' };
  }
  const { error } = await sb.from('attendance').insert({
    tenant_id: params.tenantId,
    branch_id: branchUuid,
    user_id: params.userId,
    source: params.record.source,
    qr_window_slot: params.qrWindowSlot ?? null,
    checked_in_at: params.record.markedAtIso,
  });
  return error ? { error: error.message } : {};
}

export async function syncMealToBackend(params: {
  tenantId: string;
  userId: string;
  meal: MealEntry;
}): Promise<void> {
  const sb = getSupabaseClient();
  if (!sb) return;
  await sb.from('meals').insert({
    tenant_id: params.tenantId,
    user_id: params.userId,
    date_key: params.meal.dateKey,
    meal_type: params.meal.mealType,
    dish_name: params.meal.dishName,
    calories: params.meal.calories,
    protein_g: params.meal.proteinG,
    carbs_g: params.meal.carbsG,
    fat_g: params.meal.fatG,
    fiber_g: params.meal.fiberG,
    health_score: params.meal.healthScore,
    detected_items: params.meal.detectedItems,
    insights: params.meal.insights,
    logged_at: params.meal.loggedAtIso,
  });
}

export async function syncHealthSnapshotToBackend(params: {
  tenantId: string;
  userId: string;
  snapshot: HealthSnapshot;
}): Promise<void> {
  const sb = getSupabaseClient();
  if (!sb) return;
  const snapshotDate = params.snapshot.syncedAtIso.slice(0, 10);
  await sb.from('health_snapshots').upsert(
    {
      tenant_id: params.tenantId,
      user_id: params.userId,
      provider: params.snapshot.provider,
      snapshot_date: snapshotDate,
      steps: params.snapshot.steps,
      active_calories: params.snapshot.activeCalories,
      sleep_minutes: params.snapshot.sleepMinutes,
      resting_heart_rate: params.snapshot.restingHeartRate,
      distance_km: params.snapshot.distanceKm,
      active_minutes: params.snapshot.activeMinutes,
      recovery_score: params.snapshot.recoveryScore,
      synced_at: params.snapshot.syncedAtIso,
    },
    { onConflict: 'user_id,provider,snapshot_date' },
  );
}
