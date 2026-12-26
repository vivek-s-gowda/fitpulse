export type NavSection =
  | 'overview'
  | 'members'
  | 'attendance'
  | 'classes'
  | 'plans'
  | 'staff'
  | 'notifications'
  | 'branding';

export type MemberStatus = 'active' | 'frozen' | 'expired';

export interface MemberRow {
  id: string;
  membershipId?: string;
  name: string;
  phone: string;
  email: string;
  planName: string;
  branchName: string;
  status: MemberStatus;
  expiresAt: string;
  daysRemaining?: number;
  checkInsMonth: number;
}

export interface ClassRow {
  id: string;
  title: string;
  category: string;
  trainer: string;
  branchId?: string;
  branchName: string;
  schedule: string;
  startsAt?: string;
  intensity?: 'Low' | 'Medium' | 'High';
  caloriesEst?: number;
  durationMin: number;
  booked: number;
  capacity: number;
  cancelled: boolean;
}

export interface AttendanceRow {
  id: string;
  memberName: string;
  branchId: string;
  branchName: string;
  source: 'qr' | 'desk';
  checkedInAt: string;
}

export interface BroadcastRow {
  id: string;
  audience: string;
  title: string;
  body: string;
  createdAt: string;
}

export interface PlanRow {
  id: string;
  name: string;
  tier: string;
  durationDays: number;
  priceCents: number;
  currency: string;
  isActive: boolean;
}

export interface PaymentRow {
  id: string;
  memberName: string;
  planName: string;
  amountCents: number;
  currency: string;
  method: string;
  paidAt: string;
}

export interface StaffRow {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: 'member' | 'trainer' | 'staff' | 'owner' | 'super_admin';
}

export interface RosterEntry {
  id: string;
  memberName: string;
  status: 'booked' | 'waitlisted' | 'attended' | 'cancelled' | 'no_show';
  bookedAt: string;
}
