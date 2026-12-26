import React, { useEffect, useMemo, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  Bell,
  CalendarDays,
  ClipboardList,
  CreditCard,
  Download,
  Dumbbell,
  LayoutDashboard,
  LogOut,
  Moon,
  Palette,
  Pencil,
  Plus,
  Printer,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Sun,
  Trash2,
  UserCog,
  Users,
} from 'lucide-react';
import type { Session } from '@supabase/supabase-js';
import baseGymConfig from '../../config/gymConfig.json';
import { isSupabaseConfigured, supabase } from './supabase';
import {
  AttendanceRow,
  BroadcastRow,
  ClassRow,
  MemberRow,
  MemberStatus,
  NavSection,
  PaymentRow,
  PlanRow,
  RosterEntry,
  StaffRow,
} from './types';

const NAV_ITEMS: {
  id: NavSection;
  label: string;
  icon: React.ComponentType<{ size?: number }>;
}[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'members', label: 'Members', icon: Users },
  { id: 'attendance', label: 'Attendance & QR', icon: QrCode },
  { id: 'classes', label: 'Classes & Trainers', icon: CalendarDays },
  { id: 'plans', label: 'Plans & Revenue', icon: CreditCard },
  { id: 'staff', label: 'Trainers & Staff', icon: UserCog },
  { id: 'notifications', label: 'Broadcasts', icon: Bell },
  { id: 'branding', label: 'Branding & Config', icon: Palette },
];

const PEAK_HOURS = [
  { label: '6 AM', pct: 74 },
  { label: '7 AM', pct: 95 },
  { label: '8 AM', pct: 82 },
  { label: '10 AM', pct: 34 },
  { label: '5 PM', pct: 68 },
  { label: '6 PM', pct: 91 },
  { label: '7 PM', pct: 88 },
  { label: '8 PM', pct: 52 },
];

function downloadCsv(filename: string, headers: string[], rows: string[][]) {
  const escape = (val: string) => `"${String(val).replace(/"/g, '""')}"`;
  const csv = [
    headers.map(escape).join(','),
    ...rows.map((r) => r.map(escape).join(',')),
  ].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function makeRotatingSlot(nowMs: number): { slot: number; remaining: number } {
  const slotSizeSec = 30;
  const epochSec = Math.floor(nowMs / 1000);
  const slot = Math.floor(epochSec / slotSizeSec);
  const remaining = slotSizeSec - (epochSec % slotSizeSec);
  return { slot, remaining };
}

function toLocalDatetimeInput(iso?: string): string {
  const d = iso ? new Date(iso) : new Date(Date.now() + 86400000);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

async function extractFunctionError(error: unknown): Promise<string> {
  if (!error || typeof error !== 'object') return 'Request failed';
  const errObj = error as { message?: string; context?: { clone?: () => { text: () => Promise<string> } } };
  if (errObj.context && typeof errObj.context.clone === 'function') {
    try {
      const raw = await errObj.context.clone().text();
      if (raw) {
        try {
          const parsed = JSON.parse(raw) as { error?: string; message?: string };
          if (parsed.error) return parsed.error;
          if (parsed.message) return parsed.message;
        } catch {
          return raw.slice(0, 180);
        }
      }
    } catch {
      // Fall back to error.message
    }
  }
  return errObj.message || 'Request failed';
}

export const App: React.FC = () => {
  const [dark, setDark] = useState(
    () =>
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches,
  );
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(!isSupabaseConfigured);
  const [authRole, setAuthRole] = useState<string | null>(null);
  const [tenantId, setTenantId] = useState<string | null>(null);
  const [remoteBranches, setRemoteBranches] = useState<
    Array<{ id: string; code: string; name: string }>
  >([]);
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loginBusy, setLoginBusy] = useState(false);

  const [section, setSection] = useState<NavSection>('overview');

  // Dynamic branding state synced with /config/gymConfig.json
  const [config, setConfig] = useState(baseGymConfig);

  // Core operational state (persisted locally + synced via Supabase when configured)
  const [members, setMembers] = useState<MemberRow[]>(() => {
    const saved = localStorage.getItem('gym_admin_members');
    return saved ? (JSON.parse(saved) as MemberRow[]) : [];
  });
  const [classes, setClasses] = useState<ClassRow[]>(() => {
    const saved = localStorage.getItem('gym_admin_classes');
    return saved ? (JSON.parse(saved) as ClassRow[]) : [];
  });
  const [attendance, setAttendance] = useState<AttendanceRow[]>(() => {
    const saved = localStorage.getItem('gym_admin_attendance');
    return saved ? (JSON.parse(saved) as AttendanceRow[]) : [];
  });
  const [broadcasts, setBroadcasts] = useState<BroadcastRow[]>(() => {
    const saved = localStorage.getItem('gym_admin_broadcasts');
    return saved ? (JSON.parse(saved) as BroadcastRow[]) : [];
  });

  // Search / filters
  const [memberQuery, setMemberQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | MemberStatus>('all');
  const [selectedBranchId, setSelectedBranchId] = useState(
    config.centers[0]?.id ?? 'center-main',
  );
  const [deskMemberName, setDeskMemberName] = useState('');

  // Rotating / Static QR state
  const [qrMode, setQrMode] = useState<'static' | 'rotating'>('static');
  const [qrTick, setQrTick] = useState(() => makeRotatingSlot(Date.now()));

  // Modals
  const [renewingMember, setRenewingMember] = useState<MemberRow | null>(null);
  const [renewPlanName, setRenewPlanName] = useState(config.defaultMembership.planName);
  const [renewExpiresAt, setRenewExpiresAt] = useState(
    new Date(Date.now() + 86400000 * 30).toISOString().slice(0, 10),
  );
  const [renewAmount, setRenewAmount] = useState('1999');
  const [renewMethod, setRenewMethod] = useState<'upi' | 'cash' | 'card' | 'online'>('upi');
  const [renewingBusy, setRenewingBusy] = useState(false);

  const [plans, setPlans] = useState<PlanRow[]>([]);
  const [payments, setPayments] = useState<PaymentRow[]>([]);
  const [staffList, setStaffList] = useState<StaffRow[]>([]);
  const [rosterMap, setRosterMap] = useState<Record<string, RosterEntry[]>>({});
  const [rosterClass, setRosterClass] = useState<ClassRow | null>(null);
  const [addPlanOpen, setAddPlanOpen] = useState(false);
  const [newPlan, setNewPlan] = useState({
    name: '',
    tier: 'Elite',
    durationDays: 30,
    priceInr: 1999,
  });
  const [promoteMemberId, setPromoteMemberId] = useState('');
  const [promoteRole, setPromoteRole] = useState<'trainer' | 'staff'>('trainer');

  const [addMemberOpen, setAddMemberOpen] = useState(false);
  const [creatingMember, setCreatingMember] = useState(false);
  const [createMemberError, setCreateMemberError] = useState<string | null>(null);
  const [createdCredentials, setCreatedCredentials] = useState<{
    name: string;
    email: string;
    tempPassword: string;
    memberCode: string;
  } | null>(null);
  const [newMember, setNewMember] = useState({
    name: '',
    phone: '',
    email: '',
    tempPassword: '',
    planName: config.defaultMembership.planName,
    branchName: config.centers[0]?.name ?? config.gymName,
    expiresAt: new Date(Date.now() + 86400000 * 30).toISOString().slice(0, 10),
  });

  const generateTempPassword = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
    let out = 'Gym@';
    for (let i = 0; i < 6; i++) {
      out += chars[Math.floor(Math.random() * chars.length)];
    }
    setNewMember((m) => ({ ...m, tempPassword: out }));
  };

  const [addClassOpen, setAddClassOpen] = useState(false);
  const [newClass, setNewClass] = useState({
    title: '',
    category: 'Strength',
    trainer: '',
    branchName: config.centers[0]?.name ?? config.gymName,
    startsAtLocal: toLocalDatetimeInput(),
    intensity: 'Medium' as 'Low' | 'Medium' | 'High',
    durationMin: 50,
    capacity: 20,
    caloriesEst: 450,
  });

  const [editingClass, setEditingClass] = useState<ClassRow | null>(null);
  const [editClassForm, setEditClassForm] = useState({
    title: '',
    category: 'Strength',
    trainer: '',
    branchName: config.centers[0]?.name ?? config.gymName,
    startsAtLocal: toLocalDatetimeInput(),
    intensity: 'Medium' as 'Low' | 'Medium' | 'High',
    durationMin: 50,
    capacity: 20,
    caloriesEst: 450,
  });
  const [savingClassEdit, setSavingClassEdit] = useState(false);
  const [deletingClass, setDeletingClass] = useState<ClassRow | null>(null);
  const [deletingClassBusy, setDeletingClassBusy] = useState(false);

  const [broadcastForm, setBroadcastForm] = useState({
    audience: 'all',
    title: '',
    body: '',
  });
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
  }, [dark]);

  useEffect(() => {
    document.title = `${config.appName} — Owner Admin`;
  }, [config.appName]);

  useEffect(() => {
    localStorage.setItem('gym_admin_members', JSON.stringify(members));
  }, [members]);

  useEffect(() => {
    localStorage.setItem('gym_admin_classes', JSON.stringify(classes));
  }, [classes]);

  useEffect(() => {
    localStorage.setItem('gym_admin_attendance', JSON.stringify(attendance));
  }, [attendance]);

  useEffect(() => {
    localStorage.setItem('gym_admin_broadcasts', JSON.stringify(broadcasts));
  }, [broadcasts]);

  useEffect(() => {
    const id = window.setInterval(() => {
      setQrTick(makeRotatingSlot(Date.now()));
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  // Supabase Auth session & owner/staff role verification
  useEffect(() => {
    if (!supabase) return;
    const sb = supabase;
    let mounted = true;
    const checkProfile = async (s: Session | null) => {
      if (!mounted) return;
      setSession(s);
      if (!s) {
        setAuthRole(null);
        setAuthReady(true);
        return;
      }
      const { data } = await sb
        .from('profiles')
        .select('role')
        .eq('id', s.user.id)
        .maybeSingle();
      if (!mounted) return;
      setAuthRole((data?.role as string | undefined) ?? 'member');
      setAuthReady(true);
    };

    supabase.auth.getSession().then(({ data }) => checkProfile(data.session));
    const { data: listener } = supabase.auth.onAuthStateChange((_event, s) => {
      checkProfile(s);
    });
    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  // Optional live Supabase fetch + Realtime attendance & profiles sync
  useEffect(() => {
    if (!supabase || !session) return;
    const sb = supabase;
    if (!authRole || !['staff', 'trainer', 'owner', 'super_admin'].includes(authRole)) {
      return;
    }

    let profileNameMap = new Map<string, string>();
    let branchNameMap = new Map<string, string>();

    const loadAll = async () => {
      const [mRes, memRes, aRes, tRes, bRes, cRes, bkRes, bcRes, plRes, payRes] = await Promise.all([
        sb
          .from('profiles')
          .select('id, full_name, phone_number, email, role')
          .limit(300),
        sb
          .from('memberships')
          .select('id, user_id, plan_name, status, starts_at, expires_at')
          .order('expires_at', { ascending: false })
          .limit(500),
        sb
          .from('attendance')
          .select('id, branch_id, source, checked_in_at, user_id')
          .order('checked_in_at', { ascending: false })
          .limit(100),
        sb
          .from('tenants')
          .select('id, app_name, gym_name, bot_name, tagline, qr_prefix, brand_colors, default_goals')
          .eq('slug', baseGymConfig.appSlug)
          .maybeSingle(),
        sb.from('branches').select('id, code, name').order('created_at', { ascending: true }),
        sb
          .from('classes')
          .select('id, branch_id, title, category, trainer_name, intensity, starts_at, duration_min, capacity, calories_est, is_cancelled')
          .order('starts_at', { ascending: true }),
        sb.from('bookings').select('id, class_id, user_id, status, booked_at').in('status', ['booked', 'waitlisted']),
        sb
          .from('notification_broadcasts')
          .select('id, audience, title, body, created_at')
          .order('created_at', { ascending: false })
          .limit(50),
        sb
          .from('membership_plans')
          .select('id, name, tier, duration_days, price_cents, currency, is_active')
          .order('duration_days', { ascending: true }),
        sb
          .from('membership_payments')
          .select('id, user_id, plan_name, amount_cents, currency, payment_method, paid_at')
          .order('paid_at', { ascending: false })
          .limit(100),
      ]);

      const membershipMap = new Map<
        string,
        { id: string; plan_name: string; status: MemberStatus; expires_at: string }
      >();
      (memRes.data ?? []).forEach((mem) => {
        const uid = String(mem.user_id);
        if (!membershipMap.has(uid)) {
          membershipMap.set(uid, {
            id: String(mem.id),
            plan_name: String(mem.plan_name || baseGymConfig.defaultMembership.planName),
            status: (mem.status as MemberStatus) || 'active',
            expires_at: String(mem.expires_at || ''),
          });
        }
      });

      const bookingCountMap = new Map<string, number>();
      (bkRes.data ?? []).forEach((b) => {
        if (b.status === 'booked') {
          const cid = String(b.class_id);
          bookingCountMap.set(cid, (bookingCountMap.get(cid) ?? 0) + 1);
        }
      });

      if (tRes.data) {
        const tenantData = tRes.data;
        setTenantId(String(tenantData.id));
        setConfig((prev) => ({
          ...prev,
          appName: tenantData.app_name || prev.appName,
          gymName: tenantData.gym_name || prev.gymName,
          botName: tenantData.bot_name || prev.botName,
          tagline: tenantData.tagline || prev.tagline,
          qrPrefix: tenantData.qr_prefix || prev.qrPrefix,
          brandColors: tenantData.brand_colors || prev.brandColors,
          defaultGoals: tenantData.default_goals || prev.defaultGoals,
        }));
      }

      if (bRes.data) {
        const bList = bRes.data.map((b) => ({
          id: String(b.id),
          code: String(b.code),
          name: String(b.name),
        }));
        setRemoteBranches(bList);
        branchNameMap = new Map(bList.map((b) => [b.id, b.name]));
      }

      if (mRes.data) {
        const now = new Date();
        const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        const todayYmd = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

        profileNameMap = new Map(
          mRes.data.map((p) => [
            String(p.id),
            String(p.full_name || p.email || p.phone_number || 'Member'),
          ]),
        );
        setMembers(
          mRes.data.map((p) => {
            const mem = membershipMap.get(String(p.id));
            const expiresAt = mem?.expires_at || '—';
            let daysRemaining: number | undefined;
            if (expiresAt !== '—') {
              const parts = expiresAt.split('-').map(Number);
              if (parts.length === 3 && !parts.some((n) => Number.isNaN(n))) {
                const expDate = new Date(parts[0], parts[1] - 1, parts[2]);
                daysRemaining = Math.round(
                  (expDate.getTime() - todayStart.getTime()) / 86400000,
                );
              }
            }
            const rawStatus = mem?.status ?? 'active';
            const effectiveStatus: MemberStatus =
              rawStatus === 'frozen'
                ? 'frozen'
                : rawStatus === 'expired' || (expiresAt !== '—' && expiresAt < todayYmd)
                  ? 'expired'
                  : 'active';

            return {
              id: p.id as string,
              membershipId: mem?.id,
              name: (p.full_name as string) || 'Member',
              phone: (p.phone_number as string) || '—',
              email: (p.email as string) || '—',
              planName: mem?.plan_name ?? baseGymConfig.defaultMembership.planName,
              branchName: branchNameMap.values().next().value ?? baseGymConfig.gymName,
              status: effectiveStatus,
              expiresAt,
              daysRemaining,
              checkInsMonth: 0,
            };
          }),
        );
      }

      if (cRes.data) {
        setClasses(
          cRes.data.map((c) => ({
            id: String(c.id),
            title: String(c.title),
            category: String(c.category),
            trainer: String(c.trainer_name || 'Coach'),
            branchId: String(c.branch_id),
            branchName: branchNameMap.get(String(c.branch_id)) ?? baseGymConfig.gymName,
            startsAt: String(c.starts_at),
            intensity: (c.intensity as 'Low' | 'Medium' | 'High') || 'Medium',
            caloriesEst: Number(c.calories_est) || 450,
            schedule: new Date(String(c.starts_at)).toLocaleString([], {
              weekday: 'short',
              hour: '2-digit',
              minute: '2-digit',
            }),
            durationMin: Number(c.duration_min) || 50,
            booked: bookingCountMap.get(String(c.id)) ?? 0,
            capacity: Number(c.capacity) || 20,
            cancelled: Boolean(c.is_cancelled),
          })),
        );
      }

      if (aRes.data) {
        setAttendance(
          aRes.data.map((r) => ({
            id: r.id as string,
            memberName:
              profileNameMap.get(String(r.user_id)) ??
              String(r.user_id).slice(0, 8),
            branchId: String(r.branch_id),
            branchName:
              branchNameMap.get(String(r.branch_id)) ?? baseGymConfig.gymName,
            source: (r.source === 'desk' ? 'desk' : 'qr') as 'qr' | 'desk',
            checkedInAt: String(r.checked_in_at),
          })),
        );
      }

      if (bcRes.data) {
        setBroadcasts(
          bcRes.data.map((b) => ({
            id: String(b.id),
            audience: String(b.audience),
            title: String(b.title),
            body: String(b.body),
            createdAt: String(b.created_at),
          })),
        );
      }

      if (mRes.data) {
        setStaffList(
          mRes.data
            .filter((p) => ['trainer', 'staff', 'owner', 'super_admin'].includes(String(p.role)))
            .map((p) => ({
              id: String(p.id),
              name: String(p.full_name || p.email || 'Staff'),
              email: String(p.email || '—'),
              phone: String(p.phone_number || '—'),
              role: p.role as StaffRow['role'],
            })),
        );
      }

      if (bkRes.data) {
        const rMap: Record<string, RosterEntry[]> = {};
        bkRes.data.forEach((b) => {
          const cid = String(b.class_id);
          if (!rMap[cid]) rMap[cid] = [];
          rMap[cid].push({
            id: String(b.id),
            memberName:
              profileNameMap.get(String(b.user_id)) ?? String(b.user_id).slice(0, 8),
            status: b.status as RosterEntry['status'],
            bookedAt: String(b.booked_at),
          });
        });
        setRosterMap(rMap);
      }

      if (plRes.data) {
        setPlans(
          plRes.data.map((pl) => ({
            id: String(pl.id),
            name: String(pl.name),
            tier: String(pl.tier || 'Elite'),
            durationDays: Number(pl.duration_days) || 30,
            priceCents: Number(pl.price_cents) || 0,
            currency: String(pl.currency || 'INR'),
            isActive: Boolean(pl.is_active),
          })),
        );
      }

      if (payRes.data) {
        setPayments(
          payRes.data.map((py) => ({
            id: String(py.id),
            memberName:
              profileNameMap.get(String(py.user_id)) ?? String(py.user_id).slice(0, 8),
            planName: String(py.plan_name),
            amountCents: Number(py.amount_cents) || 0,
            currency: String(py.currency || 'INR'),
            method: String(py.payment_method || 'upi'),
            paidAt: String(py.paid_at),
          })),
        );
      }
    };

    loadAll();

    const channel = sb
      .channel('admin-live-sync')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'attendance' },
        (payload) => {
          const r = payload.new as Record<string, unknown>;
          setAttendance((prev) => [
            {
              id: String(r.id),
              memberName:
                profileNameMap.get(String(r.user_id)) ??
                String(r.user_id ?? 'Member').slice(0, 8),
              branchId: String(r.branch_id ?? ''),
              branchName:
                branchNameMap.get(String(r.branch_id)) ?? baseGymConfig.gymName,
              source: r.source === 'desk' ? 'desk' : 'qr',
              checkedInAt: String(r.checked_in_at ?? new Date().toISOString()),
            },
            ...prev,
          ]);
        },
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'profiles' },
        () => {
          loadAll();
        },
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'classes' },
        () => {
          loadAll();
        },
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'bookings' },
        () => {
          loadAll();
        },
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'memberships' },
        () => {
          loadAll();
        },
      )
      .subscribe();

    return () => {
      sb.removeChannel(channel);
    };
  }, [session, authRole]);

  const handleAdminSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    setLoginError(null);
    setLoginBusy(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: loginEmail.trim(),
        password: loginPassword,
      });
      if (error) setLoginError(error.message);
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setLoginBusy(false);
    }
  };

  const handleAdminSignOut = async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
    setSession(null);
    setAuthRole(null);
  };

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 2600);
  };

  const selectedBranch =
    remoteBranches.find((b) => b.id === selectedBranchId || b.code === selectedBranchId) ??
    config.centers.find((c) => c.id === selectedBranchId) ??
    remoteBranches[0] ??
    config.centers[0];

  const rotatingQrPayload = useMemo(
    () =>
      JSON.stringify({
        type: config.qrPrefix,
        gym: config.gymName,
        centerId: selectedBranch?.id ?? 'center-main',
        centerCode:
          'code' in (selectedBranch ?? {})
            ? (selectedBranch as { code: string }).code
            : selectedBranch?.id ?? 'center-main',
        centerName: selectedBranch?.name ?? config.gymName,
        windowSlot: qrTick.slot,
      }),
    [config.qrPrefix, config.gymName, selectedBranch, qrTick.slot],
  );

  const staticQrPayload = useMemo(
    () =>
      JSON.stringify({
        type: config.qrPrefix,
        gym: config.gymName,
        centerId: selectedBranch?.id ?? 'center-main',
        centerCode:
          'code' in (selectedBranch ?? {})
            ? (selectedBranch as { code: string }).code
            : selectedBranch?.id ?? 'center-main',
        centerName: selectedBranch?.name ?? config.gymName,
        mode: 'static',
      }),
    [config.qrPrefix, config.gymName, selectedBranch],
  );

  const activeQrPayload = qrMode === 'static' ? staticQrPayload : rotatingQrPayload;

  const handlePrintStaticPoster = () => {
    const svgEl = document.getElementById('branch-qr-svg');
    if (!svgEl) return;
    const svgMarkup = new XMLSerializer().serializeToString(svgEl);
    const branchTitle = selectedBranch?.name ?? config.gymName;
    const win = window.open('', '_blank', 'width=720,height=900');
    if (!win) {
      showToast('Please allow popups to print the door poster');
      return;
    }
    win.document.write(`<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${config.gymName} — ${branchTitle} Check-In QR</title>
  <style>
    * { box-sizing: border-box; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
    body { margin: 0; padding: 36px; display: flex; justify-content: center; align-items: center; min-height: 100vh; background: #f8fafc; }
    .poster { width: 100%; max-width: 520px; background: #ffffff; border: 2px solid #e2e8f0; border-radius: 28px; padding: 40px 32px; text-align: center; }
    .brand { font-size: 14px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: ${config.brandColors.primary}; margin-bottom: 8px; }
    h1 { margin: 0 0 6px; font-size: 30px; color: #0f172a; }
    .branch { font-size: 16px; color: #475569; margin-bottom: 28px; }
    .qr-wrap { display: inline-flex; padding: 20px; border-radius: 22px; border: 2px solid #e2e8f0; background: #ffffff; }
    .qr-wrap svg { width: 280px; height: 280px; display: block; }
    .cta { margin: 26px 0 8px; font-size: 18px; font-weight: 700; color: #0f172a; }
    .sub { margin: 0; font-size: 14px; color: #64748b; line-height: 1.5; }
    @media print {
      body { background: #ffffff; padding: 0; }
      .poster { border: 2px solid #cbd5e1; box-shadow: none; }
    }
  </style>
</head>
<body>
  <div class="poster">
    <div class="brand">${config.appName} Check-In</div>
    <h1>${config.gymName}</h1>
    <div class="branch">${branchTitle}</div>
    <div class="qr-wrap">${svgMarkup}</div>
    <div class="cta">Scan at the Front Door to Mark Attendance</div>
    <p class="sub">Open the ${config.appName} mobile app, sign in, and tap the QR Scan button to check in instantly.</p>
  </div>
  <script>window.onload = () => { window.print(); };</script>
</body>
</html>`);
    win.document.close();
  };

  const handleDownloadQrPng = () => {
    const svgEl = document.getElementById('branch-qr-svg');
    if (!svgEl) return;
    const svgData = new XMLSerializer().serializeToString(svgEl);
    const img = new Image();
    const svgBlob = new Blob([svgData], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);
    img.onload = () => {
      const size = 900;
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size + 160;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = '#0f172a';
        ctx.font = 'bold 34px -apple-system, BlinkMacSystemFont, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`${config.gymName} — ${selectedBranch?.name ?? 'Check-In'}`, size / 2, 62);
        ctx.fillStyle = '#475569';
        ctx.font = '22px -apple-system, BlinkMacSystemFont, sans-serif';
        ctx.fillText(`Scan with ${config.appName} app to mark attendance`, size / 2, 102);
        ctx.drawImage(img, 90, 140, size - 180, size - 180);
        const pngUrl = canvas.toDataURL('image/png');
        const a = document.createElement('a');
        a.href = pngUrl;
        a.download = `${config.appSlug}-${(selectedBranch?.name ?? 'branch').toLowerCase().replace(/[^a-z0-9]+/g, '-')}-door-qr.png`;
        a.click();
        showToast('Downloaded printable Door QR PNG');
      }
      URL.revokeObjectURL(url);
    };
    img.src = url;
  };

  const filteredMembers = useMemo(() => {
    const q = memberQuery.trim().toLowerCase();
    return members.filter((m) => {
      const matchesStatus = statusFilter === 'all' || m.status === statusFilter;
      const matchesQuery =
        !q ||
        m.name.toLowerCase().includes(q) ||
        m.phone.toLowerCase().includes(q) ||
        m.email.toLowerCase().includes(q);
      return matchesStatus && matchesQuery;
    });
  }, [members, memberQuery, statusFilter]);

  const activeMembersCount = members.filter((m) => m.status === 'active').length;
  const expiring5dCount = members.filter(
    (m) =>
      m.status === 'active' &&
      typeof m.daysRemaining === 'number' &&
      m.daysRemaining >= 0 &&
      m.daysRemaining <= 5,
  ).length;
  const expiringSoonCount = members.filter((m) => {
    if (m.status !== 'active' || !m.expiresAt || m.expiresAt === '—') return false;
    return typeof m.daysRemaining === 'number' && m.daysRemaining >= 0 && m.daysRemaining <= 5;
  }).length;
  const totalSeats = classes.reduce((a, c) => a + c.capacity, 0);
  const bookedSeats = classes.reduce((a, c) => a + c.booked, 0);
  const fillRate = totalSeats > 0 ? Math.round((bookedSeats / totalSeats) * 100) : 0;

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateMemberError(null);
    if (!newMember.name.trim()) {
      setCreateMemberError('Full name is required.');
      return;
    }
    if (!newMember.email.trim().includes('@')) {
      setCreateMemberError('Enter a valid email address for the member.');
      return;
    }
    if (newMember.tempPassword.length < 8) {
      setCreateMemberError('Temporary password must be at least 8 characters.');
      return;
    }

    if (supabase) {
      setCreatingMember(true);
      try {
        const matchedBranch = remoteBranches.find((b) => b.name === newMember.branchName);
        const { data, error } = await supabase.functions.invoke('create-member', {
          body: {
            fullName: newMember.name.trim(),
            email: newMember.email.trim().toLowerCase(),
            phone: newMember.phone.trim() || undefined,
            tempPassword: newMember.tempPassword,
            planName: newMember.planName.trim(),
            branchId: matchedBranch?.id,
            expiresAt: newMember.expiresAt,
          },
        });
        if (error || data?.error) {
          setCreateMemberError(String(data?.error || error?.message || 'Failed to create member.'));
          return;
        }
        const m = data.member as {
          id: string;
          fullName: string;
          email: string;
          phone: string | null;
          memberCode: string;
          planName: string;
          expiresAt: string;
        };
        setMembers((prev) => [
          {
            id: m.id,
            name: m.fullName,
            phone: m.phone || '—',
            email: m.email,
            planName: m.planName,
            branchName: newMember.branchName,
            status: 'active',
            expiresAt: m.expiresAt,
            checkInsMonth: 0,
          },
          ...prev,
        ]);
        setCreatedCredentials({
          name: m.fullName,
          email: m.email,
          tempPassword: newMember.tempPassword,
          memberCode: m.memberCode,
        });
        setNewMember({
          ...newMember,
          name: '',
          phone: '',
          email: '',
          tempPassword: '',
        });
        setAddMemberOpen(false);
        showToast(`Created member ${m.fullName} — password reset required on first login`);
      } finally {
        setCreatingMember(false);
      }
      return;
    }

    setCreateMemberError('Connect Supabase to create login accounts with temporary passwords.');
  };

  const handleToggleMemberStatus = async (memberId: string, next: MemberStatus) => {
    const target = members.find((m) => m.id === memberId);
    const nextExpiry =
      next === 'active' && target?.status === 'expired'
        ? new Date(Date.now() + 86400000 * 30).toISOString().slice(0, 10)
        : target?.expiresAt && target.expiresAt !== '—'
          ? target.expiresAt
          : new Date(Date.now() + 86400000 * 30).toISOString().slice(0, 10);

    if (supabase && tenantId) {
      if (target?.membershipId) {
        const { error } = await supabase
          .from('memberships')
          .update({
            status: next,
            ...(next === 'active' && target.status === 'expired'
              ? { expires_at: nextExpiry }
              : {}),
          })
          .eq('id', target.membershipId);
        if (error) {
          showToast(`Failed to update membership: ${error.message}`);
          return;
        }
      } else {
        const { error } = await supabase.from('memberships').insert({
          tenant_id: tenantId,
          user_id: memberId,
          plan_name: target?.planName || config.defaultMembership.planName,
          status: next,
          starts_at: new Date().toISOString().slice(0, 10),
          expires_at: nextExpiry,
        });
        if (error) {
          showToast(`Failed to create membership: ${error.message}`);
          return;
        }
      }
    }

    setMembers((prev) =>
      prev.map((m) =>
        m.id === memberId
          ? {
              ...m,
              status: next,
              expiresAt: nextExpiry,
            }
          : m,
      ),
    );
    showToast(`Membership status updated to ${next}`);
  };

  const openRenewModal = (m: MemberRow) => {
    setRenewingMember(m);
    setRenewPlanName(m.planName || config.defaultMembership.planName);
    const baseMs =
      m.expiresAt !== '—' && m.status === 'active'
        ? Math.max(Date.now(), new Date(m.expiresAt).getTime())
        : Date.now();
    setRenewExpiresAt(new Date(baseMs + 86400000 * 30).toISOString().slice(0, 10));
  };

  const handleRenewMembership = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!renewingMember || !renewExpiresAt) return;
    setRenewingBusy(true);

    if (supabase && tenantId) {
      let membershipId = renewingMember.membershipId;
      if (membershipId) {
        const { error } = await supabase
          .from('memberships')
          .update({
            plan_name: renewPlanName.trim() || config.defaultMembership.planName,
            status: 'active',
            expires_at: renewExpiresAt,
          })
          .eq('id', membershipId);
        if (error) {
          setRenewingBusy(false);
          showToast(`Renewal failed: ${error.message}`);
          return;
        }
      } else {
        const { data: insertedMem, error } = await supabase
          .from('memberships')
          .insert({
            tenant_id: tenantId,
            user_id: renewingMember.id,
            plan_name: renewPlanName.trim() || config.defaultMembership.planName,
            status: 'active',
            starts_at: new Date().toISOString().slice(0, 10),
            expires_at: renewExpiresAt,
          })
          .select('id')
          .maybeSingle();
        if (error) {
          setRenewingBusy(false);
          showToast(`Renewal failed: ${error.message}`);
          return;
        }
        membershipId = insertedMem?.id ? String(insertedMem.id) : undefined;
      }

      const amountInr = Number(renewAmount) || 0;
      if (amountInr > 0) {
        const matchedPlan = plans.find((p) => p.name === renewPlanName.trim());
        await supabase.from('membership_payments').insert({
          tenant_id: tenantId,
          user_id: renewingMember.id,
          membership_id: membershipId ?? null,
          plan_id: matchedPlan?.id ?? null,
          plan_name: renewPlanName.trim() || config.defaultMembership.planName,
          amount_cents: Math.round(amountInr * 100),
          currency: 'INR',
          payment_method: renewMethod,
          recorded_by: session?.user?.id ?? null,
        });
      }
    }

    setMembers((prev) =>
      prev.map((m) =>
        m.id === renewingMember.id
          ? {
              ...m,
              planName: renewPlanName.trim() || m.planName,
              status: 'active',
              expiresAt: renewExpiresAt,
              daysRemaining: Math.round(
                (new Date(renewExpiresAt).getTime() - Date.now()) / 86400000,
              ),
            }
          : m,
      ),
    );
    setRenewingBusy(false);
    setRenewingMember(null);
    showToast(`Renewed ${renewingMember.name} until ${renewExpiresAt}`);
  };

  const handleCreatePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPlan.name.trim() || !supabase || !tenantId) return;
    const { error } = await supabase.from('membership_plans').insert({
      tenant_id: tenantId,
      name: newPlan.name.trim(),
      tier: newPlan.tier.trim() || 'Elite',
      duration_days: Number(newPlan.durationDays) || 30,
      price_cents: Math.round((Number(newPlan.priceInr) || 0) * 100),
      currency: 'INR',
      is_active: true,
    });
    if (error) {
      showToast(`Failed to create plan: ${error.message}`);
      return;
    }
    setNewPlan({ name: '', tier: 'Elite', durationDays: 30, priceInr: 1999 });
    setAddPlanOpen(false);
    showToast('Membership plan created');
  };

  const handleTogglePlanActive = async (plan: PlanRow) => {
    if (!supabase) return;
    const { error } = await supabase
      .from('membership_plans')
      .update({ is_active: !plan.isActive })
      .eq('id', plan.id);
    if (error) {
      showToast(`Failed to update plan: ${error.message}`);
      return;
    }
    setPlans((prev) =>
      prev.map((p) => (p.id === plan.id ? { ...p, isActive: !p.isActive } : p)),
    );
    showToast(`${plan.name} ${!plan.isActive ? 'activated' : 'paused'}`);
  };

  const handleUpdateStaffRole = async (
    userId: string,
    nextRole: StaffRow['role'],
  ) => {
    if (!supabase) return;
    const { error } = await supabase
      .from('profiles')
      .update({ role: nextRole })
      .eq('id', userId);
    if (error) {
      showToast(`Role update failed: ${error.message}`);
      return;
    }
    showToast(`Updated role to ${nextRole}`);
  };

  const handleSendExpiryReminders = async () => {
    if (!supabase) {
      showToast('Connect Supabase to send push reminders.');
      return;
    }
    const title = `${config.appName}: Membership Expiring Soon`;
    const body = `Your ${config.gymName} plan expires within 5 days. Renew today to keep uninterrupted gym & QR check-in access.`;
    const { data, error } = await supabase.functions.invoke('send-broadcast', {
      body: {
        audience: 'expiring_5d',
        title,
        body,
      },
    });
    if (error) {
      const detail = await extractFunctionError(error);
      showToast(`Push reminder error: ${detail}`);
      return;
    }
    const sentCount = Number((data as { sentCount?: number } | null)?.sentCount ?? 0);
    showToast(`Sent 5-day expiry reminder to ${sentCount} registered device(s)`);
  };

  const handleDeskCheckIn = async (e: React.FormEvent) => {
    e.preventDefault();
    const query = deskMemberName.trim();
    if (!query) return;

    const lower = query.toLowerCase();
    const matchedMember = members.find(
      (m) =>
        m.name.toLowerCase() === lower ||
        m.email.toLowerCase() === lower ||
        m.phone.toLowerCase() === lower ||
        m.name.toLowerCase().includes(lower),
    );

    if (matchedMember && matchedMember.status !== 'active') {
      showToast(
        `${matchedMember.name}'s plan is ${matchedMember.status}. Please renew before check-in.`,
      );
      return;
    }

    const branchUuid =
      remoteBranches.find(
        (b) => b.id === selectedBranch?.id || b.code === selectedBranch?.id,
      )?.id ?? remoteBranches[0]?.id;

    if (supabase && tenantId && matchedMember && branchUuid) {
      const { error } = await supabase.from('attendance').insert({
        tenant_id: tenantId,
        branch_id: branchUuid,
        user_id: matchedMember.id,
        source: 'desk',
        verified_by: session?.user?.id ?? null,
      });
      if (error) {
        showToast(`Desk check-in failed: ${error.message}`);
        return;
      }
      setDeskMemberName('');
      showToast(`Checked in ${matchedMember.name} (saved to cloud)`);
      return;
    }

    const row: AttendanceRow = {
      id: `att-${Date.now()}`,
      memberName: matchedMember?.name ?? query,
      branchId: selectedBranch?.id ?? 'center-main',
      branchName: selectedBranch?.name ?? config.gymName,
      source: 'desk',
      checkedInAt: new Date().toISOString(),
    };
    setAttendance((prev) => [row, ...prev]);
    setDeskMemberName('');
    showToast(`Checked in ${row.memberName}`);
  };

  const handleAddClass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newClass.title.trim()) return;
    const parsedDate = newClass.startsAtLocal
      ? new Date(newClass.startsAtLocal)
      : new Date(Date.now() + 86400000);
    const startsAtIso = Number.isNaN(parsedDate.getTime())
      ? new Date(Date.now() + 86400000).toISOString()
      : parsedDate.toISOString();

    if (supabase && tenantId) {
      const targetBranch =
        remoteBranches.find((b) => b.name === newClass.branchName) ??
        remoteBranches[0];
      if (targetBranch) {
        const { error } = await supabase.from('classes').insert({
          tenant_id: tenantId,
          branch_id: targetBranch.id,
          title: newClass.title.trim(),
          category: newClass.category,
          trainer_name: newClass.trainer.trim() || 'Assigned Coach',
          intensity: newClass.intensity,
          starts_at: startsAtIso,
          duration_min: Number(newClass.durationMin) || 50,
          capacity: Number(newClass.capacity) || 20,
          calories_est: Number(newClass.caloriesEst) || 450,
        });
        if (error) {
          showToast(`Failed to publish class: ${error.message}`);
          return;
        }
        setNewClass((prev) => ({ ...prev, title: '', trainer: '' }));
        setAddClassOpen(false);
        showToast('Class published live to mobile & web');
        return;
      }
    }
    const row: ClassRow = {
      id: `cls-${Date.now()}`,
      title: newClass.title.trim(),
      category: newClass.category,
      trainer: newClass.trainer.trim() || 'Assigned Coach',
      branchName: newClass.branchName,
      startsAt: startsAtIso,
      intensity: newClass.intensity,
      caloriesEst: Number(newClass.caloriesEst) || 450,
      schedule: new Date(startsAtIso).toLocaleString([], {
        weekday: 'short',
        hour: '2-digit',
        minute: '2-digit',
      }),
      durationMin: Number(newClass.durationMin) || 50,
      booked: 0,
      capacity: Number(newClass.capacity) || 20,
      cancelled: false,
    };
    setClasses((prev) => [row, ...prev]);
    setNewClass((prev) => ({ ...prev, title: '', trainer: '' }));
    setAddClassOpen(false);
    showToast(`Scheduled ${row.title}`);
  };

  const openEditClass = (cls: ClassRow) => {
    setEditingClass(cls);
    setEditClassForm({
      title: cls.title,
      category: cls.category,
      trainer: cls.trainer,
      branchName: cls.branchName,
      startsAtLocal: toLocalDatetimeInput(cls.startsAt),
      intensity: cls.intensity ?? 'Medium',
      durationMin: cls.durationMin || 50,
      capacity: cls.capacity || 20,
      caloriesEst: cls.caloriesEst ?? 450,
    });
  };

  const handleUpdateClass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingClass || !editClassForm.title.trim()) return;
    setSavingClassEdit(true);

    const parsedDate = editClassForm.startsAtLocal
      ? new Date(editClassForm.startsAtLocal)
      : editingClass.startsAt
        ? new Date(editingClass.startsAt)
        : new Date(Date.now() + 86400000);
    const startsAtIso = Number.isNaN(parsedDate.getTime())
      ? new Date(Date.now() + 86400000).toISOString()
      : parsedDate.toISOString();

    const targetBranch = remoteBranches.find(
      (b) => b.name === editClassForm.branchName,
    );

    if (supabase) {
      const updatePayload: Record<string, unknown> = {
        title: editClassForm.title.trim(),
        category: editClassForm.category,
        trainer_name: editClassForm.trainer.trim() || 'Assigned Coach',
        intensity: editClassForm.intensity,
        starts_at: startsAtIso,
        duration_min: Number(editClassForm.durationMin) || 50,
        capacity: Number(editClassForm.capacity) || 20,
        calories_est: Number(editClassForm.caloriesEst) || 450,
      };
      if (targetBranch) {
        updatePayload.branch_id = targetBranch.id;
      }

      const { error } = await supabase
        .from('classes')
        .update(updatePayload)
        .eq('id', editingClass.id);

      if (error) {
        setSavingClassEdit(false);
        showToast(`Failed to update class: ${error.message}`);
        return;
      }
    }

    const updatedRow: ClassRow = {
      ...editingClass,
      title: editClassForm.title.trim(),
      category: editClassForm.category,
      trainer: editClassForm.trainer.trim() || 'Assigned Coach',
      branchId: targetBranch?.id ?? editingClass.branchId,
      branchName: editClassForm.branchName,
      startsAt: startsAtIso,
      intensity: editClassForm.intensity,
      caloriesEst: Number(editClassForm.caloriesEst) || 450,
      durationMin: Number(editClassForm.durationMin) || 50,
      capacity: Number(editClassForm.capacity) || 20,
      schedule: new Date(startsAtIso).toLocaleString([], {
        weekday: 'short',
        hour: '2-digit',
        minute: '2-digit',
      }),
    };

    setClasses((prev) =>
      prev.map((row) => (row.id === editingClass.id ? updatedRow : row)),
    );
    setSavingClassEdit(false);
    setEditingClass(null);
    showToast(`${updatedRow.title} updated live on mobile & web`);
  };

  const handleDeleteClass = async () => {
    if (!deletingClass) return;
    setDeletingClassBusy(true);
    if (supabase) {
      const { error } = await supabase
        .from('classes')
        .delete()
        .eq('id', deletingClass.id);
      if (error) {
        setDeletingClassBusy(false);
        showToast(`Delete failed: ${error.message}`);
        return;
      }
    }
    const removedTitle = deletingClass.title;
    setClasses((prev) => prev.filter((row) => row.id !== deletingClass.id));
    setDeletingClassBusy(false);
    setDeletingClass(null);
    showToast(`${removedTitle} deleted`);
  };

  const handleSendBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!broadcastForm.title.trim() || !broadcastForm.body.trim()) return;
    const row: BroadcastRow = {
      id: `bc-${Date.now()}`,
      audience: broadcastForm.audience,
      title: broadcastForm.title.trim(),
      body: broadcastForm.body.trim(),
      createdAt: new Date().toISOString(),
    };
    if (supabase) {
      const branchUuid =
        remoteBranches.find(
          (b) => b.id === selectedBranch?.id || b.code === selectedBranch?.id,
        )?.id ?? undefined;
      const { data, error } = await supabase.functions.invoke('send-broadcast', {
        body: {
          audience: row.audience,
          branchId: row.audience === 'branch' ? branchUuid : undefined,
          title: row.title,
          body: row.body,
        },
      });
      if (error) {
        const detail = await extractFunctionError(error);
        showToast(`Broadcast failed: ${detail}`);
        return;
      }
      const matched = Number((data as { matchedTokens?: number } | null)?.matchedTokens ?? 0);
      const sent = Number((data as { sentCount?: number } | null)?.sentCount ?? 0);
      showToast(
        matched > 0
          ? `Broadcast sent to ${sent}/${matched} registered device(s)`
          : 'Broadcast saved (0 mobile push tokens registered yet)',
      );
    } else {
      showToast('Notification broadcast queued');
    }
    setBroadcasts((prev) => [row, ...prev]);
    setBroadcastForm({ audience: 'all', title: '', body: '' });
  };

  const handleDownloadConfig = () => {
    const blob = new Blob([JSON.stringify(config, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'gymConfig.json';
    a.click();
    URL.revokeObjectURL(url);
    showToast('Downloaded updated gymConfig.json');
  };

  const handleSaveBranding = async () => {
    if (supabase) {
      const { error } = await supabase
        .from('tenants')
        .update({
          app_name: config.appName,
          gym_name: config.gymName,
          bot_name: config.botName,
          tagline: config.tagline,
          qr_prefix: config.qrPrefix,
          brand_colors: config.brandColors,
          default_goals: config.defaultGoals,
        })
        .eq('slug', config.appSlug);
      if (error) {
        showToast(`Supabase save error: ${error.message}`);
        return;
      }
      showToast('Branding saved to Supabase');
      return;
    }
    handleDownloadConfig();
  };

  if (isSupabaseConfigured && !authReady) {
    return (
      <div className="modal-backdrop" style={{ background: 'var(--bg)' }}>
        <div className="status-pill">Loading admin session...</div>
      </div>
    );
  }

  if (isSupabaseConfigured && (!session || !['staff', 'trainer', 'owner', 'super_admin'].includes(authRole ?? ''))) {
    return (
      <div className="modal-backdrop" style={{ background: 'var(--bg)' }}>
        <form className="modal-card" onSubmit={handleAdminSignIn}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div className="brand-mark">
              <ShieldCheck size={20} />
            </div>
            <div>
              <h1 className="section-title">{config.appName} Admin</h1>
              <div className="brand-sub">{config.gymName} Owner Portal</div>
            </div>
          </div>

          {session && authRole === 'member' && (
            <div className="badge badge-expired" style={{ padding: '10px 12px', borderRadius: 12 }}>
              Signed in as member. Owner or staff role required in public.profiles.
            </div>
          )}

          {loginError && (
            <div className="badge badge-expired" style={{ padding: '10px 12px', borderRadius: 12 }}>
              {loginError}
            </div>
          )}

          <div className="field">
            <label>Admin Email</label>
            <input
              className="input"
              type="email"
              required
              value={loginEmail}
              onChange={(e) => setLoginEmail(e.target.value)}
              placeholder="owner@yourgym.com"
            />
          </div>
          <div className="field">
            <label>Password</label>
            <input
              className="input"
              type="password"
              required
              value={loginPassword}
              onChange={(e) => setLoginPassword(e.target.value)}
              placeholder="••••••••"
            />
          </div>

          <button type="submit" className="btn btn-primary" disabled={loginBusy} style={{ justifyContent: 'center' }}>
            {loginBusy ? 'Signing in...' : 'Sign In to Admin Dashboard'}
          </button>

          {session && (
            <button type="button" className="btn" onClick={handleAdminSignOut} style={{ justifyContent: 'center' }}>
              <LogOut size={15} /> Sign Out
            </button>
          )}
        </form>
      </div>
    );
  }

  return (
    <div className="layout">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">
            <Dumbbell size={20} />
          </div>
          <div>
            <div className="brand-title">{config.appName}</div>
            <div className="brand-sub">{config.gymName}</div>
          </div>
        </div>

        <nav className="nav">
          {NAV_ITEMS.filter(
            (item) =>
              item.id !== 'branding' ||
              !isSupabaseConfigured ||
              authRole === 'super_admin',
          ).map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                className={`nav-btn ${section === item.id ? 'active' : ''}`}
                onClick={() => setSection(item.id)}
              >
                <Icon size={18} />
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="sidebar-foot">
          <div className="status-pill">
            <span
              className="status-dot"
              style={{
                background: isSupabaseConfigured ? '#16a34a' : '#f59e0b',
              }}
            />
            {isSupabaseConfigured ? `Live (${authRole ?? 'admin'})` : 'Local Admin Workspace'}
          </div>
          {isSupabaseConfigured && session && (
            <button className="btn btn-sm" onClick={handleAdminSignOut}>
              <LogOut size={14} /> Sign Out
            </button>
          )}
        </div>
      </aside>

      <main className="main">
        <header className="topbar">
          <div>
            <h1 className="page-title">
              {NAV_ITEMS.find((i) => i.id === section)?.label}
            </h1>
            <p className="page-sub">
              {config.gymName} · {config.primaryBranch}, {config.city}
            </p>
          </div>
          <div className="topbar-actions">
            <button
              className="icon-btn"
              onClick={() => setDark((d) => !d)}
              title="Toggle theme"
            >
              {dark ? <Sun size={18} /> : <Moon size={18} />}
            </button>
            <button
              className="btn btn-primary"
              onClick={() => setSection('attendance')}
            >
              <QrCode size={16} />
              Branch QR
            </button>
          </div>
        </header>

        {toast && <div className="notice">{toast}</div>}

        {!isSupabaseConfigured && (
          <div className="notice">
            Connect Supabase by adding <code>VITE_SUPABASE_URL</code> and{' '}
            <code>VITE_SUPABASE_ANON_KEY</code> to <code>admin-web/.env</code>{' '}
            after running <code>supabase/schema.sql</code>.
          </div>
        )}

        {section === 'overview' && (
          <>
            <div className="kpi-grid">
              <div className="card">
                <div className="kpi-label">Active Members</div>
                <div className="kpi-value">{activeMembersCount}</div>
                <div className="kpi-meta">{members.length} total records</div>
              </div>
              <div className="card">
                <div className="kpi-label">Check-Ins Logged</div>
                <div className="kpi-value">{attendance.length}</div>
                <div className="kpi-meta">Across {config.centers.length} branches</div>
              </div>
              <div className="card">
                <div className="kpi-label">Class Fill Rate</div>
                <div className="kpi-value">{fillRate}%</div>
                <div className="kpi-meta">{classes.length} scheduled sessions</div>
              </div>
              <div className="card">
                <div className="kpi-label">Expiring (14d)</div>
                <div className="kpi-value">{expiringSoonCount}</div>
                <div className="kpi-meta">Ready for renewal reminder</div>
              </div>
            </div>

            <div className="two-col">
              <div className="card">
                <div className="section-head">
                  <h2 className="section-title">Peak Check-In Hours</h2>
                  <span className="badge badge-blue">Weekly Pattern</span>
                </div>
                <div className="bars">
                  {PEAK_HOURS.map((h) => (
                    <div key={h.label} className="bar-col">
                      <div className="bar-track">
                        <div className="bar-fill" style={{ height: `${h.pct}%` }} />
                      </div>
                      <span className="bar-label">{h.label}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="card">
                <div className="section-head">
                  <h2 className="section-title">Recent Attendance</h2>
                  <button
                    className="btn btn-sm"
                    onClick={() => setSection('attendance')}
                  >
                    View all
                  </button>
                </div>
                {attendance.length === 0 ? (
                  <div className="empty">
                    No check-ins recorded yet. Open Attendance & QR to display
                    your rotating branch code or record a desk check-in.
                  </div>
                ) : (
                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>Member</th>
                          <th>Branch</th>
                          <th>Time</th>
                        </tr>
                      </thead>
                      <tbody>
                        {attendance.slice(0, 6).map((a) => (
                          <tr key={a.id}>
                            <td>{a.memberName}</td>
                            <td>{a.branchName}</td>
                            <td>
                              {new Date(a.checkedInAt).toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          </>
        )}

        {section === 'members' && (
          <div className="card">
            <div className="section-head">
              <h2 className="section-title">Member Directory</h2>
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                {expiring5dCount > 0 && (
                  <button
                    className="btn"
                    onClick={handleSendExpiryReminders}
                    title="Send daily push reminder to members expiring within 5 days"
                  >
                    <Bell size={15} /> Notify Expiring ({expiring5dCount})
                  </button>
                )}
                <button
                  className="btn"
                  onClick={() =>
                    downloadCsv(
                      'members.csv',
                      ['Name', 'Phone', 'Email', 'Plan', 'Branch', 'Status', 'Expires'],
                      members.map((m) => [
                        m.name,
                        m.phone,
                        m.email,
                        m.planName,
                        m.branchName,
                        m.status,
                        m.expiresAt,
                      ]),
                    )
                  }
                >
                  <Download size={15} /> Export CSV
                </button>
                <button
                  className="btn btn-primary"
                  onClick={() => setAddMemberOpen(true)}
                >
                  <Plus size={15} /> Add Member
                </button>
              </div>
            </div>

            <div className="toolbar">
              <input
                className="input"
                style={{ maxWidth: 300 }}
                placeholder="Search by name, phone, email..."
                value={memberQuery}
                onChange={(e) => setMemberQuery(e.target.value)}
              />
              {(['all', 'active', 'frozen', 'expired'] as const).map((s) => (
                <button
                  key={s}
                  className={`chip ${statusFilter === s ? 'active' : ''}`}
                  onClick={() => setStatusFilter(s)}
                >
                  {s[0].toUpperCase() + s.slice(1)}
                </button>
              ))}
            </div>

            {filteredMembers.length === 0 ? (
              <div className="empty">
                No members match your filters. Click <strong>Add Member</strong>{' '}
                to enroll a new gym member.
              </div>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Member</th>
                      <th>Contact</th>
                      <th>Plan</th>
                      <th>Branch</th>
                      <th>Expires</th>
                      <th>Status</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredMembers.map((m) => (
                      <tr key={m.id}>
                        <td>
                          <strong>{m.name}</strong>
                        </td>
                        <td>{m.phone !== '—' ? m.phone : m.email}</td>
                        <td>{m.planName}</td>
                        <td>{m.branchName}</td>
                        <td>
                          {m.expiresAt}
                          {typeof m.daysRemaining === 'number' &&
                            m.status === 'active' &&
                            m.daysRemaining >= 0 &&
                            m.daysRemaining <= 5 && (
                              <div className="brand-sub" style={{ color: '#d97706' }}>
                                {m.daysRemaining === 0
                                  ? 'Expires today'
                                  : `Expires in ${m.daysRemaining}d`}
                              </div>
                            )}
                        </td>
                        <td>
                          <span className={`badge badge-${m.status}`}>
                            {m.status}
                          </span>
                        </td>
                        <td>
                          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                            <button
                              className="btn btn-sm btn-primary"
                              onClick={() => openRenewModal(m)}
                            >
                              Renew
                            </button>
                            {m.status === 'active' ? (
                              <button
                                className="btn btn-sm"
                                onClick={() => handleToggleMemberStatus(m.id, 'frozen')}
                              >
                                Freeze
                              </button>
                            ) : (
                              <button
                                className="btn btn-sm"
                                onClick={() => handleToggleMemberStatus(m.id, 'active')}
                              >
                                Activate
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {section === 'attendance' && (
          <div className="two-col">
            <div className="card qr-panel">
              <h2 className="section-title">
                {qrMode === 'static' ? 'Static Door QR Code' : 'Rotating Branch QR Code'}
              </h2>
              <p className="page-sub" style={{ marginTop: -8 }}>
                {qrMode === 'static'
                  ? 'Permanent branch QR — print and paste on your gym front door.'
                  : 'Rotates every 30 seconds to prevent screenshot sharing.'}
              </p>

              <div className="toolbar" style={{ marginBottom: 4 }}>
                <button
                  type="button"
                  className={`chip ${qrMode === 'static' ? 'active' : ''}`}
                  onClick={() => setQrMode('static')}
                >
                  Static Door QR (Printable)
                </button>
                <button
                  type="button"
                  className={`chip ${qrMode === 'rotating' ? 'active' : ''}`}
                  onClick={() => setQrMode('rotating')}
                >
                  Rotating 30s QR
                </button>
              </div>

              <div className="status-pill">
                <span>{selectedBranch?.name ?? config.gymName}</span>
              </div>

              <div className="qr-box">
                <QRCodeSVG
                  id="branch-qr-svg"
                  value={activeQrPayload}
                  size={220}
                  fgColor="#202325"
                />
              </div>

              {qrMode === 'static' ? (
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={handlePrintStaticPoster}
                  >
                    <Printer size={15} /> Print Door Poster
                  </button>
                  <button
                    type="button"
                    className="btn"
                    onClick={handleDownloadQrPng}
                  >
                    <Download size={15} /> Download PNG
                  </button>
                </div>
              ) : (
                <>
                  <div className="status-pill">
                    <RefreshCw size={14} />
                    Refreshes in <strong>{qrTick.remaining}s</strong> · Slot #{qrTick.slot}
                  </div>

                  <div className="progress-track" style={{ width: '100%', maxWidth: 260 }}>
                    <div
                      className="progress-fill"
                      style={{ width: `${(qrTick.remaining / 30) * 100}%` }}
                    />
                  </div>
                </>
              )}
            </div>

            <div className="card">
              <div className="section-head">
                <h2 className="section-title">Attendance Feed</h2>
                <button
                  className="btn btn-sm"
                  onClick={() =>
                    downloadCsv(
                      'attendance.csv',
                      ['Member', 'Branch', 'Source', 'Timestamp'],
                      attendance.map((a) => [
                        a.memberName,
                        a.branchName,
                        a.source,
                        a.checkedInAt,
                      ]),
                    )
                  }
                >
                  <Download size={14} /> CSV
                </button>
              </div>

              <form onSubmit={handleDeskCheckIn} className="toolbar">
                <input
                  className="input"
                  style={{ flex: 1 }}
                  placeholder="Manual desk check-in: member name"
                  value={deskMemberName}
                  onChange={(e) => setDeskMemberName(e.target.value)}
                />
                <button type="submit" className="btn btn-dark">
                  Check In
                </button>
              </form>

              {attendance.length === 0 ? (
                <div className="empty">No check-ins recorded yet.</div>
              ) : (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Member</th>
                        <th>Branch</th>
                        <th>Method</th>
                        <th>Time</th>
                      </tr>
                    </thead>
                    <tbody>
                      {attendance.map((a) => (
                        <tr key={a.id}>
                          <td>
                            <strong>{a.memberName}</strong>
                          </td>
                          <td>{a.branchName}</td>
                          <td>
                            <span className="badge badge-blue">
                              {a.source.toUpperCase()}
                            </span>
                          </td>
                          <td>
                            {new Date(a.checkedInAt).toLocaleString([], {
                              month: 'short',
                              day: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {section === 'classes' && (
          <div className="card">
            <div className="section-head">
              <h2 className="section-title">Group Classes & Trainers</h2>
              <button
                className="btn btn-primary"
                onClick={() => setAddClassOpen(true)}
              >
                <Plus size={15} /> Create Class
              </button>
            </div>

            {classes.length === 0 ? (
              <div className="empty">
                No classes scheduled yet. Click <strong>Create Class</strong> to
                publish Strength, HRX, Yoga, Boxing, Dance, or HIIT sessions.
              </div>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Class</th>
                      <th>Category</th>
                      <th>Trainer</th>
                      <th>Schedule</th>
                      <th>Capacity</th>
                      <th>Status</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {classes.map((c) => (
                      <tr key={c.id}>
                        <td>
                          <strong>{c.title}</strong>
                          <div className="brand-sub">{c.branchName}</div>
                        </td>
                        <td>
                          <span className="badge badge-blue">{c.category}</span>
                        </td>
                        <td>{c.trainer}</td>
                        <td>
                          {c.schedule} ({c.durationMin}m)
                        </td>
                        <td style={{ minWidth: 120 }}>
                          {c.booked}/{c.capacity}
                          <div className="progress-track" style={{ marginTop: 4 }}>
                            <div
                              className="progress-fill"
                              style={{
                                width: `${Math.min(100, (c.booked / Math.max(1, c.capacity)) * 100)}%`,
                              }}
                            />
                          </div>
                        </td>
                        <td>
                          <span
                            className={`badge ${c.cancelled ? 'badge-expired' : 'badge-active'}`}
                          >
                            {c.cancelled ? 'cancelled' : 'active'}
                          </span>
                        </td>
                        <td>
                          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                            <button
                              className="btn btn-sm"
                              title="Class roster & waitlist"
                              onClick={() => setRosterClass(c)}
                            >
                              <ClipboardList size={13} /> Roster
                              {(rosterMap[c.id]?.filter((r) => r.status === 'waitlisted').length ?? 0) > 0 &&
                                ` (+${rosterMap[c.id].filter((r) => r.status === 'waitlisted').length} WL)`}
                            </button>
                            <button
                              className="btn btn-sm"
                              title="Edit class"
                              onClick={() => openEditClass(c)}
                            >
                              <Pencil size={13} /> Edit
                            </button>
                            <button
                              className="btn btn-sm"
                              onClick={async () => {
                                const nextCancelled = !c.cancelled;
                                if (supabase) {
                                  const { error } = await supabase
                                    .from('classes')
                                    .update({ is_cancelled: nextCancelled })
                                    .eq('id', c.id);
                                  if (error) {
                                    showToast(`Update failed: ${error.message}`);
                                    return;
                                  }
                                }
                                setClasses((prev) =>
                                  prev.map((row) =>
                                    row.id === c.id
                                      ? { ...row, cancelled: nextCancelled }
                                      : row,
                                  ),
                                );
                                showToast(
                                  nextCancelled
                                    ? `${c.title} cancelled (hidden on mobile)`
                                    : `${c.title} restored live on mobile`,
                                );
                              }}
                            >
                              {c.cancelled ? 'Restore' : 'Cancel'}
                            </button>
                            <button
                              className="btn btn-sm btn-danger-outline"
                              title="Delete class"
                              onClick={() => setDeletingClass(c)}
                            >
                              <Trash2 size={13} /> Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {section === 'plans' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <div className="kpi-grid">
              <div className="card">
                <div className="kpi-label">Total Revenue</div>
                <div className="kpi-value">
                  ₹
                  {Math.round(
                    payments.reduce((acc, p) => acc + p.amountCents, 0) / 100,
                  ).toLocaleString()}
                </div>
                <div className="kpi-meta">{payments.length} recorded payment(s)</div>
              </div>
              <div className="card">
                <div className="kpi-label">Active Plans</div>
                <div className="kpi-value">
                  {plans.filter((p) => p.isActive).length}
                </div>
                <div className="kpi-meta">{plans.length} total plan templates</div>
              </div>
            </div>

            <div className="two-col">
              <div className="card">
                <div className="section-head">
                  <h2 className="section-title">Membership Plans</h2>
                  <button
                    className="btn btn-primary btn-sm"
                    onClick={() => setAddPlanOpen(true)}
                  >
                    <Plus size={14} /> Add Plan
                  </button>
                </div>
                {plans.length === 0 ? (
                  <div className="empty">No membership plans found.</div>
                ) : (
                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>Plan</th>
                          <th>Duration</th>
                          <th>Price</th>
                          <th>Status</th>
                          <th>Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {plans.map((pl) => (
                          <tr key={pl.id}>
                            <td>
                              <strong>{pl.name}</strong>
                              <div className="brand-sub">{pl.tier}</div>
                            </td>
                            <td>{pl.durationDays} days</td>
                            <td>₹{Math.round(pl.priceCents / 100).toLocaleString()}</td>
                            <td>
                              <span
                                className={`badge ${pl.isActive ? 'badge-active' : 'badge-frozen'}`}
                              >
                                {pl.isActive ? 'active' : 'paused'}
                              </span>
                            </td>
                            <td>
                              <button
                                className="btn btn-sm"
                                onClick={() => handleTogglePlanActive(pl)}
                              >
                                {pl.isActive ? 'Pause' : 'Activate'}
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div className="card">
                <div className="section-head">
                  <h2 className="section-title">Recent Payments & Invoices</h2>
                </div>
                {payments.length === 0 ? (
                  <div className="empty">
                    No payments recorded yet. Renew any member to log a cash, UPI, or card payment.
                  </div>
                ) : (
                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>Member</th>
                          <th>Plan</th>
                          <th>Amount</th>
                          <th>Method</th>
                          <th>Date</th>
                        </tr>
                      </thead>
                      <tbody>
                        {payments.map((py) => (
                          <tr key={py.id}>
                            <td><strong>{py.memberName}</strong></td>
                            <td>{py.planName}</td>
                            <td>₹{Math.round(py.amountCents / 100).toLocaleString()}</td>
                            <td><span className="badge badge-blue">{py.method.toUpperCase()}</span></td>
                            <td>{new Date(py.paidAt).toLocaleDateString()}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {section === 'staff' && (
          <div className="card">
            <div className="section-head">
              <h2 className="section-title">Trainers & Staff</h2>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!promoteMemberId) return;
                  await handleUpdateStaffRole(promoteMemberId, promoteRole);
                  setPromoteMemberId('');
                }}
                style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}
              >
                <select
                  className="select"
                  value={promoteMemberId}
                  onChange={(e) => setPromoteMemberId(e.target.value)}
                  style={{ minWidth: 200 }}
                >
                  <option value="">Select member to assign...</option>
                  {members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({m.email !== '—' ? m.email : m.phone})
                    </option>
                  ))}
                </select>
                <select
                  className="select"
                  value={promoteRole}
                  onChange={(e) => setPromoteRole(e.target.value as 'trainer' | 'staff')}
                >
                  <option value="trainer">Trainer</option>
                  <option value="staff">Front Desk Staff</option>
                </select>
                <button type="submit" className="btn btn-primary btn-sm">
                  Assign Role
                </button>
              </form>
            </div>
            {staffList.length === 0 ? (
              <div className="empty">No trainers or staff assigned yet.</div>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Name</th>
                      <th>Contact</th>
                      <th>Role</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {staffList.map((st) => (
                      <tr key={st.id}>
                        <td><strong>{st.name}</strong></td>
                        <td>{st.email !== '—' ? st.email : st.phone}</td>
                        <td><span className="badge badge-blue">{st.role}</span></td>
                        <td>
                          {st.role !== 'owner' && st.role !== 'super_admin' && (
                            <button
                              className="btn btn-sm"
                              onClick={() => handleUpdateStaffRole(st.id, 'member')}
                            >
                              Set Member
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {section === 'notifications' && (
          <div className="two-col">
            <form className="card" onSubmit={handleSendBroadcast}>
              <h2 className="section-title" style={{ marginBottom: 14 }}>
                Send Push Broadcast
              </h2>
              <div className="field" style={{ marginBottom: 12 }}>
                <label>Audience</label>
                <select
                  className="select"
                  value={broadcastForm.audience}
                  onChange={(e) =>
                    setBroadcastForm((f) => ({ ...f, audience: e.target.value }))
                  }
                >
                  <option value="all">All Active Members</option>
                  <option value="expiring_5d">Expiring Within 5 Days</option>
                  <option value="expiring_soon">Expiring Within 14 Days</option>
                  <option value="inactive_5d">Inactive 5+ Days</option>
                </select>
              </div>
              <div className="field" style={{ marginBottom: 12 }}>
                <label>Notification Title</label>
                <input
                  className="input"
                  placeholder="e.g. Weekend Bootcamp Slot Open"
                  value={broadcastForm.title}
                  onChange={(e) =>
                    setBroadcastForm((f) => ({ ...f, title: e.target.value }))
                  }
                />
              </div>
              <div className="field" style={{ marginBottom: 16 }}>
                <label>Message Body</label>
                <textarea
                  className="textarea"
                  rows={4}
                  placeholder="Write a concise update for members..."
                  value={broadcastForm.body}
                  onChange={(e) =>
                    setBroadcastForm((f) => ({ ...f, body: e.target.value }))
                  }
                />
              </div>
              <button type="submit" className="btn btn-primary">
                <Bell size={15} /> Send Broadcast
              </button>
            </form>

            <div className="card">
              <h2 className="section-title" style={{ marginBottom: 14 }}>
                Broadcast History
              </h2>
              {broadcasts.length === 0 ? (
                <div className="empty">No broadcasts sent yet.</div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  {broadcasts.map((b) => (
                    <div
                      key={b.id}
                      style={{
                        padding: 14,
                        borderRadius: 14,
                        background: 'var(--surface-soft)',
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          marginBottom: 4,
                        }}
                      >
                        <strong>{b.title}</strong>
                        <span className="badge badge-blue">
                          {b.audience.replace('_', ' ')}
                        </span>
                      </div>
                      <div className="page-sub" style={{ margin: 0 }}>
                        {b.body}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {section === 'branding' &&
          (!isSupabaseConfigured || authRole === 'super_admin') && (
          <div className="card">
            <div className="section-head">
              <div>
                <h2 className="section-title">Dynamic App & Gym Branding</h2>
                <p className="page-sub">
                  Synced with <code>config/gymConfig.json</code> and Supabase{' '}
                  <code>tenants</code> table.
                </p>
              </div>
              <div style={{ display: 'flex', gap: 10 }}>
                <button className="btn" onClick={handleDownloadConfig}>
                  <Download size={15} /> Download JSON
                </button>
                <button className="btn btn-primary" onClick={handleSaveBranding}>
                  Save Branding
                </button>
              </div>
            </div>

            <div className="field-grid">
              <div className="field">
                <label>App Name</label>
                <input
                  className="input"
                  value={config.appName}
                  onChange={(e) =>
                    setConfig((c) => ({ ...c, appName: e.target.value }))
                  }
                />
              </div>
              <div className="field">
                <label>Gym Name</label>
                <input
                  className="input"
                  value={config.gymName}
                  onChange={(e) =>
                    setConfig((c) => ({ ...c, gymName: e.target.value }))
                  }
                />
              </div>
              <div className="field">
                <label>AI Assistant Name</label>
                <input
                  className="input"
                  value={config.botName}
                  onChange={(e) =>
                    setConfig((c) => ({ ...c, botName: e.target.value }))
                  }
                />
              </div>
              <div className="field">
                <label>QR Prefix</label>
                <input
                  className="input"
                  value={config.qrPrefix}
                  onChange={(e) =>
                    setConfig((c) => ({ ...c, qrPrefix: e.target.value }))
                  }
                />
              </div>
              <div className="field">
                <label>Tagline</label>
                <input
                  className="input"
                  value={config.tagline}
                  onChange={(e) =>
                    setConfig((c) => ({ ...c, tagline: e.target.value }))
                  }
                />
              </div>
              <div className="field">
                <label>Primary Brand Color</label>
                <input
                  className="input"
                  value={config.brandColors.primary}
                  onChange={(e) =>
                    setConfig((c) => ({
                      ...c,
                      brandColors: { ...c.brandColors, primary: e.target.value },
                    }))
                  }
                />
              </div>
              <div className="field">
                <label>Default Daily Intake Goal (kcal)</label>
                <input
                  className="input"
                  type="number"
                  value={config.defaultGoals.dailyCalorieIntake}
                  onChange={(e) =>
                    setConfig((c) => ({
                      ...c,
                      defaultGoals: {
                        ...c.defaultGoals,
                        dailyCalorieIntake: Number(e.target.value) || 2100,
                      },
                    }))
                  }
                />
              </div>
              <div className="field">
                <label>Default Targeted Burn Goal (kcal)</label>
                <input
                  className="input"
                  type="number"
                  value={config.defaultGoals.dailyCalorieBurn}
                  onChange={(e) =>
                    setConfig((c) => ({
                      ...c,
                      defaultGoals: {
                        ...c.defaultGoals,
                        dailyCalorieBurn: Number(e.target.value) || 650,
                      },
                    }))
                  }
                />
              </div>
            </div>
          </div>
        )}
      </main>

      {renewingMember && (
        <div className="modal-backdrop" onClick={() => setRenewingMember(null)}>
          <form
            className="modal-card"
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleRenewMembership}
          >
            <h2 className="section-title">Renew Membership</h2>
            <p className="page-sub" style={{ marginTop: -8 }}>
              Update plan & expiry date for <strong>{renewingMember.name}</strong>.
            </p>
            <div className="field">
              <label>Plan Name</label>
              <input
                className="input"
                required
                value={renewPlanName}
                onChange={(e) => setRenewPlanName(e.target.value)}
              />
            </div>
            <div className="field">
              <label>Quick Duration</label>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {[30, 90, 180, 365].map((days) => (
                  <button
                    key={days}
                    type="button"
                    className="btn btn-sm"
                    onClick={() =>
                      setRenewExpiresAt(
                        new Date(Date.now() + 86400000 * days)
                          .toISOString()
                          .slice(0, 10),
                      )
                    }
                  >
                    +{days}d
                  </button>
                ))}
              </div>
            </div>
            <div className="field">
              <label>New Expiry Date</label>
              <input
                className="input"
                type="date"
                required
                value={renewExpiresAt}
                onChange={(e) => setRenewExpiresAt(e.target.value)}
              />
            </div>
            <div className="field-grid">
              <div className="field">
                <label>Amount Paid (INR)</label>
                <input
                  className="input"
                  type="number"
                  min={0}
                  value={renewAmount}
                  onChange={(e) => setRenewAmount(e.target.value)}
                />
              </div>
              <div className="field">
                <label>Payment Method</label>
                <select
                  className="select"
                  value={renewMethod}
                  onChange={(e) =>
                    setRenewMethod(e.target.value as 'upi' | 'cash' | 'card' | 'online')
                  }
                >
                  <option value="upi">UPI</option>
                  <option value="cash">Cash</option>
                  <option value="card">Card</option>
                  <option value="online">Online</option>
                </select>
              </div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button
                type="button"
                className="btn"
                onClick={() => setRenewingMember(null)}
              >
                Cancel
              </button>
              <button type="submit" className="btn btn-primary" disabled={renewingBusy}>
                {renewingBusy ? 'Renewing...' : 'Save & Activate'}
              </button>
            </div>
          </form>
        </div>
      )}

      {addPlanOpen && (
        <div className="modal-backdrop" onClick={() => setAddPlanOpen(false)}>
          <form
            className="modal-card"
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleCreatePlan}
          >
            <h2 className="section-title">Create Membership Plan</h2>
            <div className="field">
              <label>Plan Name</label>
              <input
                className="input"
                required
                placeholder="e.g. 6-Month Transformation"
                value={newPlan.name}
                onChange={(e) => setNewPlan((p) => ({ ...p, name: e.target.value }))}
              />
            </div>
            <div className="field-grid">
              <div className="field">
                <label>Tier</label>
                <input
                  className="input"
                  value={newPlan.tier}
                  onChange={(e) => setNewPlan((p) => ({ ...p, tier: e.target.value }))}
                />
              </div>
              <div className="field">
                <label>Duration (days)</label>
                <input
                  className="input"
                  type="number"
                  min={1}
                  value={newPlan.durationDays}
                  onChange={(e) =>
                    setNewPlan((p) => ({ ...p, durationDays: Number(e.target.value) || 30 }))
                  }
                />
              </div>
            </div>
            <div className="field">
              <label>Price (INR)</label>
              <input
                className="input"
                type="number"
                min={0}
                value={newPlan.priceInr}
                onChange={(e) =>
                  setNewPlan((p) => ({ ...p, priceInr: Number(e.target.value) || 0 }))
                }
              />
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button type="button" className="btn" onClick={() => setAddPlanOpen(false)}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary">
                Save Plan
              </button>
            </div>
          </form>
        </div>
      )}

      {rosterClass && (
        <div className="modal-backdrop" onClick={() => setRosterClass(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <h2 className="section-title">Class Roster — {rosterClass.title}</h2>
            <p className="page-sub" style={{ marginTop: -8 }}>
              {rosterClass.schedule} · Trainer: {rosterClass.trainer}
            </p>
            {(rosterMap[rosterClass.id] ?? []).length === 0 ? (
              <div className="empty">No members booked or waitlisted yet.</div>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Member</th>
                      <th>Status</th>
                      <th>Booked At</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(rosterMap[rosterClass.id] ?? []).map((r) => (
                      <tr key={r.id}>
                        <td><strong>{r.memberName}</strong></td>
                        <td>
                          <span
                            className={`badge ${r.status === 'booked' ? 'badge-active' : 'badge-frozen'}`}
                          >
                            {r.status}
                          </span>
                        </td>
                        <td>{new Date(r.bookedAt).toLocaleString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 12 }}>
              <button className="btn btn-primary" onClick={() => setRosterClass(null)}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {addMemberOpen && (
        <div className="modal-backdrop" onClick={() => setAddMemberOpen(false)}>
          <form
            className="modal-card"
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleAddMember}
          >
            <h2 className="section-title">Enroll New Member</h2>
            <div className="field">
              <label>Full Name</label>
              <input
                className="input"
                required
                value={newMember.name}
                onChange={(e) =>
                  setNewMember((m) => ({ ...m, name: e.target.value }))
                }
              />
            </div>
            <div className="field-grid">
              <div className="field">
                <label>Email (login ID) *</label>
                <input
                  className="input"
                  type="email"
                  required
                  value={newMember.email}
                  onChange={(e) =>
                    setNewMember((m) => ({ ...m, email: e.target.value }))
                  }
                />
              </div>
              <div className="field">
                <label>Phone</label>
                <input
                  className="input"
                  value={newMember.phone}
                  onChange={(e) =>
                    setNewMember((m) => ({ ...m, phone: e.target.value }))
                  }
                />
              </div>
            </div>
            <div className="field">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <label>Temporary Password (min 8 chars) *</label>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={generateTempPassword}
                >
                  Generate
                </button>
              </div>
              <input
                className="input"
                required
                minLength={8}
                placeholder="Member must change on first login"
                value={newMember.tempPassword}
                onChange={(e) =>
                  setNewMember((m) => ({ ...m, tempPassword: e.target.value }))
                }
              />
            </div>
            {createMemberError && (
              <div className="badge badge-expired" style={{ padding: '10px 12px', borderRadius: 12 }}>
                {createMemberError}
              </div>
            )}
            <div className="field-grid">
              <div className="field">
                <label>Plan Name</label>
                <input
                  className="input"
                  value={newMember.planName}
                  onChange={(e) =>
                    setNewMember((m) => ({ ...m, planName: e.target.value }))
                  }
                />
              </div>
              <div className="field">
                <label>Expiry Date</label>
                <input
                  className="input"
                  type="date"
                  value={newMember.expiresAt}
                  onChange={(e) =>
                    setNewMember((m) => ({ ...m, expiresAt: e.target.value }))
                  }
                />
              </div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button
                type="button"
                className="btn"
                onClick={() => setAddMemberOpen(false)}
              >
                Cancel
              </button>
              <button type="submit" className="btn btn-primary" disabled={creatingMember}>
                {creatingMember ? 'Creating...' : 'Create Member Account'}
              </button>
            </div>
          </form>
        </div>
      )}

      {createdCredentials && (
        <div className="modal-backdrop" onClick={() => setCreatedCredentials(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <h2 className="section-title">Member Account Created</h2>
            <p className="page-sub" style={{ marginTop: -8 }}>
              Share these temporary credentials with <strong>{createdCredentials.name}</strong>.
              They will be required to set a new password on first mobile login.
            </p>
            <div style={{ background: 'var(--surface-soft)', padding: 14, borderRadius: 14, fontSize: 13, lineHeight: 1.9 }}>
              <div><strong>Member ID:</strong> {createdCredentials.memberCode}</div>
              <div><strong>Email:</strong> {createdCredentials.email}</div>
              <div><strong>Temp Password:</strong> <code>{createdCredentials.tempPassword}</code></div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button
                className="btn"
                onClick={() => {
                  navigator.clipboard?.writeText(
                    `Email: ${createdCredentials.email}\nTemporary Password: ${createdCredentials.tempPassword}`,
                  );
                  showToast('Copied login credentials');
                }}
              >
                Copy Credentials
              </button>
              <button className="btn btn-primary" onClick={() => setCreatedCredentials(null)}>
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {addClassOpen && (
        <div className="modal-backdrop" onClick={() => setAddClassOpen(false)}>
          <form
            className="modal-card"
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleAddClass}
          >
            <h2 className="section-title">Create Group Class</h2>
            <div className="field">
              <label>Class Title</label>
              <input
                className="input"
                required
                placeholder="e.g. HRX Burn"
                value={newClass.title}
                onChange={(e) =>
                  setNewClass((c) => ({ ...c, title: e.target.value }))
                }
              />
            </div>
            <div className="field-grid">
              <div className="field">
                <label>Category</label>
                <select
                  className="select"
                  value={newClass.category}
                  onChange={(e) =>
                    setNewClass((c) => ({ ...c, category: e.target.value }))
                  }
                >
                  {['Strength', 'HRX', 'Yoga', 'Boxing', 'Dance', 'HIIT'].map(
                    (cat) => (
                      <option key={cat}>{cat}</option>
                    ),
                  )}
                </select>
              </div>
              <div className="field">
                <label>Trainer Name</label>
                <input
                  className="input"
                  placeholder="e.g. Arjun Mehta"
                  value={newClass.trainer}
                  onChange={(e) =>
                    setNewClass((c) => ({ ...c, trainer: e.target.value }))
                  }
                />
              </div>
            </div>
            <div className="field-grid">
              <div className="field">
                <label>Gym</label>
                <input
                  className="input"
                  value={selectedBranch?.name ?? config.gymName}
                  disabled
                />
              </div>
              <div className="field">
                <label>Intensity</label>
                <select
                  className="select"
                  value={newClass.intensity}
                  onChange={(e) =>
                    setNewClass((c) => ({
                      ...c,
                      intensity: e.target.value as 'Low' | 'Medium' | 'High',
                    }))
                  }
                >
                  {['Low', 'Medium', 'High'].map((lvl) => (
                    <option key={lvl}>{lvl}</option>
                  ))}
                </select>
              </div>
            </div>
            <div className="field-grid">
              <div className="field">
                <label>Start Date & Time</label>
                <input
                  className="input"
                  type="datetime-local"
                  value={newClass.startsAtLocal}
                  onChange={(e) =>
                    setNewClass((c) => ({ ...c, startsAtLocal: e.target.value }))
                  }
                />
              </div>
              <div className="field">
                <label>Duration (min)</label>
                <input
                  className="input"
                  type="number"
                  min={15}
                  value={newClass.durationMin}
                  onChange={(e) =>
                    setNewClass((c) => ({
                      ...c,
                      durationMin: Number(e.target.value) || 50,
                    }))
                  }
                />
              </div>
            </div>
            <div className="field-grid">
              <div className="field">
                <label>Capacity</label>
                <input
                  className="input"
                  type="number"
                  min={1}
                  value={newClass.capacity}
                  onChange={(e) =>
                    setNewClass((c) => ({
                      ...c,
                      capacity: Number(e.target.value) || 20,
                    }))
                  }
                />
              </div>
              <div className="field">
                <label>Est. Calories</label>
                <input
                  className="input"
                  type="number"
                  min={50}
                  value={newClass.caloriesEst}
                  onChange={(e) =>
                    setNewClass((c) => ({
                      ...c,
                      caloriesEst: Number(e.target.value) || 450,
                    }))
                  }
                />
              </div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button
                type="button"
                className="btn"
                onClick={() => setAddClassOpen(false)}
              >
                Cancel
              </button>
              <button type="submit" className="btn btn-primary">
                Publish Class
              </button>
            </div>
          </form>
        </div>
      )}

      {editingClass && (
        <div className="modal-backdrop" onClick={() => setEditingClass(null)}>
          <form
            className="modal-card"
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleUpdateClass}
          >
            <h2 className="section-title">Edit Group Class</h2>
            <div className="field">
              <label>Class Title</label>
              <input
                className="input"
                required
                value={editClassForm.title}
                onChange={(e) =>
                  setEditClassForm((c) => ({ ...c, title: e.target.value }))
                }
              />
            </div>
            <div className="field-grid">
              <div className="field">
                <label>Category</label>
                <select
                  className="select"
                  value={editClassForm.category}
                  onChange={(e) =>
                    setEditClassForm((c) => ({ ...c, category: e.target.value }))
                  }
                >
                  {['Strength', 'HRX', 'Yoga', 'Boxing', 'Dance', 'HIIT'].map(
                    (cat) => (
                      <option key={cat}>{cat}</option>
                    ),
                  )}
                </select>
              </div>
              <div className="field">
                <label>Trainer Name</label>
                <input
                  className="input"
                  value={editClassForm.trainer}
                  onChange={(e) =>
                    setEditClassForm((c) => ({ ...c, trainer: e.target.value }))
                  }
                />
              </div>
            </div>
            <div className="field-grid">
              <div className="field">
                <label>Gym</label>
                <input
                  className="input"
                  value={selectedBranch?.name ?? config.gymName}
                  disabled
                />
              </div>
              <div className="field">
                <label>Intensity</label>
                <select
                  className="select"
                  value={editClassForm.intensity}
                  onChange={(e) =>
                    setEditClassForm((c) => ({
                      ...c,
                      intensity: e.target.value as 'Low' | 'Medium' | 'High',
                    }))
                  }
                >
                  {['Low', 'Medium', 'High'].map((lvl) => (
                    <option key={lvl}>{lvl}</option>
                  ))}
                </select>
              </div>
            </div>
            <div className="field-grid">
              <div className="field">
                <label>Start Date & Time</label>
                <input
                  className="input"
                  type="datetime-local"
                  value={editClassForm.startsAtLocal}
                  onChange={(e) =>
                    setEditClassForm((c) => ({ ...c, startsAtLocal: e.target.value }))
                  }
                />
              </div>
              <div className="field">
                <label>Duration (min)</label>
                <input
                  className="input"
                  type="number"
                  min={15}
                  value={editClassForm.durationMin}
                  onChange={(e) =>
                    setEditClassForm((c) => ({
                      ...c,
                      durationMin: Number(e.target.value) || 50,
                    }))
                  }
                />
              </div>
            </div>
            <div className="field-grid">
              <div className="field">
                <label>Capacity</label>
                <input
                  className="input"
                  type="number"
                  min={1}
                  value={editClassForm.capacity}
                  onChange={(e) =>
                    setEditClassForm((c) => ({
                      ...c,
                      capacity: Number(e.target.value) || 20,
                    }))
                  }
                />
              </div>
              <div className="field">
                <label>Est. Calories</label>
                <input
                  className="input"
                  type="number"
                  min={50}
                  value={editClassForm.caloriesEst}
                  onChange={(e) =>
                    setEditClassForm((c) => ({
                      ...c,
                      caloriesEst: Number(e.target.value) || 450,
                    }))
                  }
                />
              </div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button
                type="button"
                className="btn"
                onClick={() => setEditingClass(null)}
              >
                Cancel
              </button>
              <button type="submit" className="btn btn-primary" disabled={savingClassEdit}>
                {savingClassEdit ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}

      {deletingClass && (
        <div className="modal-backdrop" onClick={() => setDeletingClass(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <h2 className="section-title">Delete Class</h2>
            <p className="page-sub" style={{ marginTop: -8 }}>
              Are you sure you want to permanently delete{' '}
              <strong>{deletingClass.title}</strong> ({deletingClass.schedule})?
              {deletingClass.booked > 0
                ? ` This will also remove ${deletingClass.booked} active member booking(s).`
                : ' This action cannot be undone.'}
            </p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button
                type="button"
                className="btn"
                onClick={() => setDeletingClass(null)}
                disabled={deletingClassBusy}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-danger"
                onClick={handleDeleteClass}
                disabled={deletingClassBusy}
              >
                {deletingClassBusy ? 'Deleting...' : 'Delete Class'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
