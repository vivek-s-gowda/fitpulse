-- =============================================================================
-- FitPulse / Multi-Tenant Gym & Wellness Production Schema (Supabase Postgres)
-- Hardened per Supabase RLS & Postgres Best Practices.
-- =============================================================================

create extension if not exists "pgcrypto";

-- Private non-exposed schema for SECURITY DEFINER helpers
create schema if not exists app_private;
revoke all on schema app_private from public;
grant usage on schema app_private to authenticated;

-- -----------------------------------------------------------------------------
-- 1. Enums
-- -----------------------------------------------------------------------------
do $$ begin
  create type public.user_role as enum ('member', 'trainer', 'staff', 'owner', 'super_admin');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.membership_status as enum ('active', 'frozen', 'expired', 'cancelled');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.booking_status as enum ('booked', 'attended', 'cancelled', 'no_show');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.class_intensity as enum ('Low', 'Medium', 'High');
exception when duplicate_object then null; end $$;

-- -----------------------------------------------------------------------------
-- 2. Tenants (White-label Gyms)
-- -----------------------------------------------------------------------------
create table if not exists public.tenants (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  app_name text not null,
  gym_name text not null,
  bot_name text not null default 'FitBot',
  tagline text not null default 'Train stronger every day',
  qr_prefix text not null default 'GYM_CHECKIN',
  brand_colors jsonb not null default '{"primary":"#0070F0","primaryDark":"#006BE5","primarySoft":"#F2F8FF","primaryPill":"#EBF4FF","inkDark":"#303437"}'::jsonb,
  default_goals jsonb not null default '{"dailyCalorieIntake":2100,"dailyCalorieBurn":650,"dailyProteinGrams":130,"dailySteps":6000}'::jsonb,
  support_email text,
  support_phone text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- 3. Branches / Centers
-- -----------------------------------------------------------------------------
create table if not exists public.branches (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  code text not null,
  name text not null,
  address text not null,
  city text,
  hours text not null default '06:00 AM – 10:00 PM',
  distance_label text,
  day_pass_price text,
  rating numeric(2,1) not null default 5.0,
  amenities text[] not null default array['Gym'],
  qr_secret text not null default encode(gen_random_bytes(24), 'hex'),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (tenant_id, code)
);

create index if not exists idx_branches_tenant on public.branches(tenant_id);

-- -----------------------------------------------------------------------------
-- 4. User Profiles (extends auth.users)
-- -----------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  home_branch_id uuid references public.branches(id) on delete set null,
  role public.user_role not null default 'member',
  full_name text not null,
  phone_number text,
  email text,
  avatar_url text,
  member_code text,
  must_change_password boolean not null default false,
  expo_push_token text,
  daily_intake_goal int not null default 2100,
  daily_burn_goal int not null default 650,
  daily_step_goal int not null default 6000,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_profiles_tenant_role on public.profiles(tenant_id, role);
create index if not exists idx_profiles_home_branch on public.profiles(home_branch_id);

-- -----------------------------------------------------------------------------
-- 5. Membership Plans & Active Memberships
-- -----------------------------------------------------------------------------
create table if not exists public.membership_plans (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  name text not null,
  tier text not null default 'Elite',
  duration_days int not null default 30,
  price_cents int not null default 0,
  currency text not null default 'INR',
  all_branches boolean not null default true,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists idx_plans_tenant on public.membership_plans(tenant_id);

create table if not exists public.memberships (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  plan_id uuid references public.membership_plans(id) on delete set null,
  plan_name text not null,
  status public.membership_status not null default 'active',
  starts_at date not null default current_date,
  expires_at date not null,
  frozen_at timestamptz,
  amount_paid_cents int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_memberships_user_status on public.memberships(user_id, status);
create index if not exists idx_memberships_tenant_expiry on public.memberships(tenant_id, expires_at);
create index if not exists idx_memberships_plan on public.memberships(plan_id);

-- -----------------------------------------------------------------------------
-- 6. Group Classes & Bookings
-- -----------------------------------------------------------------------------
create table if not exists public.classes (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  branch_id uuid not null references public.branches(id) on delete cascade,
  trainer_id uuid references public.profiles(id) on delete set null,
  trainer_name text not null,
  title text not null,
  category text not null,
  intensity public.class_intensity not null default 'Medium',
  starts_at timestamptz not null,
  duration_min int not null default 50,
  capacity int not null default 20,
  calories_est int not null default 400,
  is_cancelled boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_classes_tenant_start on public.classes(tenant_id, starts_at);
create index if not exists idx_classes_branch on public.classes(branch_id);
create index if not exists idx_classes_trainer on public.classes(trainer_id);

create table if not exists public.bookings (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  class_id uuid not null references public.classes(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  status public.booking_status not null default 'booked',
  booked_at timestamptz not null default now(),
  unique (class_id, user_id)
);

create index if not exists idx_bookings_tenant on public.bookings(tenant_id);
create index if not exists idx_bookings_user on public.bookings(user_id);

-- -----------------------------------------------------------------------------
-- 7. QR Attendance Check-Ins
-- -----------------------------------------------------------------------------
create table if not exists public.attendance (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  branch_id uuid not null references public.branches(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  source text not null check (source in ('qr', 'desk')),
  qr_window_slot bigint,
  checked_in_at timestamptz not null default now(),
  verified_by uuid references public.profiles(id) on delete set null
);

create index if not exists idx_attendance_tenant_date on public.attendance(tenant_id, checked_in_at desc);
create index if not exists idx_attendance_user_date on public.attendance(user_id, checked_in_at desc);
create index if not exists idx_attendance_branch on public.attendance(branch_id);
create index if not exists idx_attendance_verified_by on public.attendance(verified_by);

-- -----------------------------------------------------------------------------
-- 8. Meal Logs (Photo + AI Nutrition Analysis)
-- -----------------------------------------------------------------------------
create table if not exists public.meals (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  date_key date not null,
  meal_type text not null check (meal_type in ('Breakfast', 'Lunch', 'Dinner', 'Snack')),
  dish_name text not null,
  photo_path text,
  calories int not null default 0,
  protein_g int not null default 0,
  carbs_g int not null default 0,
  fat_g int not null default 0,
  fiber_g int not null default 0,
  health_score int not null default 7,
  detected_items text[] not null default array[]::text[],
  insights text[] not null default array[]::text[],
  logged_at timestamptz not null default now()
);

create index if not exists idx_meals_user_date on public.meals(user_id, date_key desc);
create index if not exists idx_meals_tenant on public.meals(tenant_id);

-- -----------------------------------------------------------------------------
-- 9. Wearable Health Snapshots (Apple Health / Health Connect / Fitbit)
-- -----------------------------------------------------------------------------
create table if not exists public.health_snapshots (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  provider text not null check (provider in ('apple_health', 'health_connect', 'fitbit')),
  snapshot_date date not null default current_date,
  steps int not null default 0,
  active_calories int not null default 0,
  sleep_minutes int not null default 0,
  resting_heart_rate int not null default 0,
  distance_km numeric(6,2) not null default 0,
  active_minutes int not null default 0,
  recovery_score int not null default 0,
  synced_at timestamptz not null default now(),
  unique (user_id, provider, snapshot_date)
);

create index if not exists idx_health_tenant on public.health_snapshots(tenant_id);

-- -----------------------------------------------------------------------------
-- 10. Notification Broadcasts & Audit Logs
-- -----------------------------------------------------------------------------
create table if not exists public.notification_broadcasts (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  branch_id uuid references public.branches(id) on delete set null,
  created_by uuid references public.profiles(id) on delete set null,
  audience text not null check (audience in ('all', 'expiring_soon', 'expiring_5d', 'inactive_5d', 'branch')),
  title text not null,
  body text not null,
  sent_count int not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists idx_broadcasts_tenant on public.notification_broadcasts(tenant_id);
create index if not exists idx_broadcasts_branch on public.notification_broadcasts(branch_id);
create index if not exists idx_broadcasts_created_by on public.notification_broadcasts(created_by);

create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id uuid,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_audit_tenant on public.audit_logs(tenant_id);
create index if not exists idx_audit_actor on public.audit_logs(actor_id);

-- -----------------------------------------------------------------------------
-- 11. Role & Tenant Helper Functions (Non-Exposed Private Schema)
-- -----------------------------------------------------------------------------
create or replace function app_private.current_user_tenant_id()
returns uuid
language sql stable security definer
set search_path = ''
as $$
  select tenant_id from public.profiles where id = (select auth.uid()) limit 1;
$$;

create or replace function app_private.current_user_role()
returns public.user_role
language sql stable security definer
set search_path = ''
as $$
  select role from public.profiles where id = (select auth.uid()) limit 1;
$$;

create or replace function app_private.is_staff_or_admin()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select coalesce(
    (select role in ('staff', 'trainer', 'owner', 'super_admin')
     from public.profiles where id = (select auth.uid()) limit 1),
    false
  );
$$;

create or replace function app_private.is_super_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select role = 'super_admin'
       from public.profiles
      where id = (select auth.uid())
      limit 1),
    false
  );
$$;

create or replace function app_private.is_owner_or_admin()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select coalesce(
    (select role in ('owner', 'super_admin')
     from public.profiles where id = (select auth.uid()) limit 1),
    false
  );
$$;

create or replace function app_private.has_active_membership(target_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = target_user_id
      and p.role in ('owner', 'super_admin', 'staff')
  )
  or exists (
    select 1
    from public.memberships m
    where m.user_id = target_user_id
      and m.status = 'active'
      and m.expires_at >= current_date
  );
$$;

revoke all on all functions in schema app_private from public;
grant execute on all functions in schema app_private to authenticated;

-- -----------------------------------------------------------------------------
-- 12. Row-Level Security Policies (explicit TO authenticated + WITH CHECK)
-- -----------------------------------------------------------------------------
alter table public.tenants enable row level security;
alter table public.branches enable row level security;
alter table public.profiles enable row level security;
alter table public.membership_plans enable row level security;
alter table public.memberships enable row level security;
alter table public.classes enable row level security;
alter table public.bookings enable row level security;
alter table public.attendance enable row level security;
alter table public.meals enable row level security;
alter table public.health_snapshots enable row level security;
alter table public.notification_broadcasts enable row level security;
alter table public.audit_logs enable row level security;

-- Tenants (readable by anon for public white-label branding bootstrap)
create policy "tenants_select_public_branding" on public.tenants
  for select to anon, authenticated
  using (true);
create policy "tenants_update_owner" on public.tenants
  for update to authenticated
  using (id = app_private.current_user_tenant_id() and app_private.is_super_admin())
  with check (id = app_private.current_user_tenant_id() and app_private.is_super_admin());

-- Branches (public directory readable by signed-in members; owners manage)
create policy "branches_select_tenant" on public.branches
  for select to authenticated
  using (tenant_id = app_private.current_user_tenant_id());
create policy "branches_insert_owner" on public.branches
  for insert to authenticated
  with check (tenant_id = app_private.current_user_tenant_id() and app_private.is_owner_or_admin());
create policy "branches_update_owner" on public.branches
  for update to authenticated
  using (tenant_id = app_private.current_user_tenant_id() and app_private.is_owner_or_admin())
  with check (tenant_id = app_private.current_user_tenant_id() and app_private.is_owner_or_admin());
create policy "branches_delete_owner" on public.branches
  for delete to authenticated
  using (tenant_id = app_private.current_user_tenant_id() and app_private.is_owner_or_admin());

-- Profiles (prevent members from changing their own role or tenant_id)
create policy "profiles_select_self_or_staff" on public.profiles
  for select to authenticated
  using (
    id = (select auth.uid())
    or (tenant_id = app_private.current_user_tenant_id() and app_private.is_staff_or_admin())
  );
create policy "profiles_insert_self_or_owner" on public.profiles
  for insert to authenticated
  with check (
    (id = (select auth.uid()) and role = 'member')
    or (tenant_id = app_private.current_user_tenant_id() and app_private.is_owner_or_admin())
  );
create policy "profiles_update_self_or_owner" on public.profiles
  for update to authenticated
  using (
    id = (select auth.uid())
    or (tenant_id = app_private.current_user_tenant_id() and app_private.is_owner_or_admin())
  )
  with check (
    (
      id = (select auth.uid())
      and role = app_private.current_user_role()
      and tenant_id = app_private.current_user_tenant_id()
    )
    or (
      tenant_id = app_private.current_user_tenant_id()
      and app_private.is_owner_or_admin()
    )
  );

-- Membership plans
create policy "plans_select_tenant" on public.membership_plans
  for select to authenticated
  using (tenant_id = app_private.current_user_tenant_id());
create policy "plans_write_owner" on public.membership_plans
  for insert to authenticated
  with check (tenant_id = app_private.current_user_tenant_id() and app_private.is_owner_or_admin());
create policy "plans_update_owner" on public.membership_plans
  for update to authenticated
  using (tenant_id = app_private.current_user_tenant_id() and app_private.is_owner_or_admin())
  with check (tenant_id = app_private.current_user_tenant_id() and app_private.is_owner_or_admin());
create policy "plans_delete_owner" on public.membership_plans
  for delete to authenticated
  using (tenant_id = app_private.current_user_tenant_id() and app_private.is_owner_or_admin());

-- Memberships
create policy "memberships_select_self_or_staff" on public.memberships
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or (tenant_id = app_private.current_user_tenant_id() and app_private.is_staff_or_admin())
  );
create policy "memberships_insert_owner" on public.memberships
  for insert to authenticated
  with check (tenant_id = app_private.current_user_tenant_id() and app_private.is_owner_or_admin());
create policy "memberships_update_owner" on public.memberships
  for update to authenticated
  using (tenant_id = app_private.current_user_tenant_id() and app_private.is_owner_or_admin())
  with check (tenant_id = app_private.current_user_tenant_id() and app_private.is_owner_or_admin());
create policy "memberships_delete_owner" on public.memberships
  for delete to authenticated
  using (tenant_id = app_private.current_user_tenant_id() and app_private.is_owner_or_admin());

-- Classes
create policy "classes_select_tenant" on public.classes
  for select to authenticated
  using (tenant_id = app_private.current_user_tenant_id());
create policy "classes_insert_staff" on public.classes
  for insert to authenticated
  with check (tenant_id = app_private.current_user_tenant_id() and app_private.is_staff_or_admin());
create policy "classes_update_staff" on public.classes
  for update to authenticated
  using (tenant_id = app_private.current_user_tenant_id() and app_private.is_staff_or_admin())
  with check (tenant_id = app_private.current_user_tenant_id() and app_private.is_staff_or_admin());
create policy "classes_delete_owner" on public.classes
  for delete to authenticated
  using (tenant_id = app_private.current_user_tenant_id() and app_private.is_owner_or_admin());

-- Bookings
create policy "bookings_select_self_or_staff" on public.bookings
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or (tenant_id = app_private.current_user_tenant_id() and app_private.is_staff_or_admin())
  );
create policy "bookings_insert_self" on public.bookings
  for insert to authenticated
  with check (user_id = (select auth.uid()) and tenant_id = app_private.current_user_tenant_id());
create policy "bookings_update_self_or_staff" on public.bookings
  for update to authenticated
  using (
    user_id = (select auth.uid())
    or (tenant_id = app_private.current_user_tenant_id() and app_private.is_staff_or_admin())
  )
  with check (
    user_id = (select auth.uid())
    or (tenant_id = app_private.current_user_tenant_id() and app_private.is_staff_or_admin())
  );

-- Attendance
create policy "attendance_select_self_or_staff" on public.attendance
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or (tenant_id = app_private.current_user_tenant_id() and app_private.is_staff_or_admin())
  );
create policy "attendance_insert_self_or_staff" on public.attendance
  for insert to authenticated
  with check (
    tenant_id = app_private.current_user_tenant_id()
    and (
      app_private.is_staff_or_admin()
      or (
        user_id = (select auth.uid())
        and app_private.has_active_membership((select auth.uid()))
      )
    )
  );

-- Meals (private per member)
create policy "meals_select_self" on public.meals
  for select to authenticated
  using (user_id = (select auth.uid()) and tenant_id = app_private.current_user_tenant_id());
create policy "meals_insert_self" on public.meals
  for insert to authenticated
  with check (user_id = (select auth.uid()) and tenant_id = app_private.current_user_tenant_id());
create policy "meals_update_self" on public.meals
  for update to authenticated
  using (user_id = (select auth.uid()) and tenant_id = app_private.current_user_tenant_id())
  with check (user_id = (select auth.uid()) and tenant_id = app_private.current_user_tenant_id());
create policy "meals_delete_self" on public.meals
  for delete to authenticated
  using (user_id = (select auth.uid()) and tenant_id = app_private.current_user_tenant_id());

-- Health snapshots (private per member)
create policy "health_select_self" on public.health_snapshots
  for select to authenticated
  using (user_id = (select auth.uid()) and tenant_id = app_private.current_user_tenant_id());
create policy "health_insert_self" on public.health_snapshots
  for insert to authenticated
  with check (user_id = (select auth.uid()) and tenant_id = app_private.current_user_tenant_id());
create policy "health_update_self" on public.health_snapshots
  for update to authenticated
  using (user_id = (select auth.uid()) and tenant_id = app_private.current_user_tenant_id())
  with check (user_id = (select auth.uid()) and tenant_id = app_private.current_user_tenant_id());
create policy "health_delete_self" on public.health_snapshots
  for delete to authenticated
  using (user_id = (select auth.uid()) and tenant_id = app_private.current_user_tenant_id());

-- Broadcasts & Audit logs
create policy "broadcasts_select_tenant" on public.notification_broadcasts
  for select to authenticated
  using (tenant_id = app_private.current_user_tenant_id());
create policy "broadcasts_insert_owner" on public.notification_broadcasts
  for insert to authenticated
  with check (tenant_id = app_private.current_user_tenant_id() and app_private.is_owner_or_admin());

create policy "audit_select_owner" on public.audit_logs
  for select to authenticated
  using (tenant_id = app_private.current_user_tenant_id() and app_private.is_owner_or_admin());
create policy "audit_insert_staff" on public.audit_logs
  for insert to authenticated
  with check (tenant_id = app_private.current_user_tenant_id() and app_private.is_staff_or_admin());

-- -----------------------------------------------------------------------------
-- 13. Realtime
-- -----------------------------------------------------------------------------
do $$ begin
  alter publication supabase_realtime add table public.attendance;
exception when duplicate_object then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.bookings;
exception when duplicate_object then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.classes;
exception when duplicate_object then null; end $$;

-- -----------------------------------------------------------------------------
-- 14. Auto-create member profile row on new Supabase Auth user signup
-- -----------------------------------------------------------------------------
create or replace function app_private.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  default_tenant_id uuid;
  display_name text;
begin
  select id into default_tenant_id
  from public.tenants
  where slug = 'fitpulse-gym'
  limit 1;

  if default_tenant_id is null then
    select id into default_tenant_id from public.tenants order by created_at asc limit 1;
  end if;

  if default_tenant_id is null then
    return new;
  end if;

  display_name := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
    nullif(trim(new.raw_user_meta_data ->> 'name'), ''),
    nullif(trim(new.email), ''),
    nullif(trim(new.phone), ''),
    'Member'
  );

  insert into public.profiles (
    id,
    tenant_id,
    role,
    full_name,
    phone_number,
    email,
    avatar_url,
    member_code
  )
  values (
    new.id,
    default_tenant_id,
    'member',
    display_name,
    new.phone,
    new.email,
    new.raw_user_meta_data ->> 'avatar_url',
    'FP-' || upper(substr(replace(new.id::text, '-', ''), 1, 8))
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

revoke all on function app_private.handle_new_auth_user() from public;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function app_private.handle_new_auth_user();
