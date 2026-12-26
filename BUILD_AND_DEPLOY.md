# FitPulse — Build & Deployment Guide

Complete reference for running, building, and deploying the **Mobile App (Expo React Native)**, **Owner Admin Dashboard (`admin-web`)**, **B2B Landing Page (`landing-web`)**, and **Supabase Backend (`pinakee`)**.

---

## 1. Repository Structure

| App / Folder | Purpose | Tech Stack |
|---|---|---|
| `/` (`App.tsx`, `src/`) | Member Mobile App (iOS & Android) | Expo SDK 58, React Native 0.88, TypeScript |
| `/admin-web` | Gym Owner & Staff Web Dashboard | React 19, Vite, TypeScript, Supabase JS |
| `/landing-web` | B2B Gym-Owner SaaS Landing Page & 3-Tier Pricing | React 19, Vite, TypeScript |
| `/supabase` | Postgres schema, RLS policies & Edge Functions | Supabase Postgres, Deno Edge Functions |
| `/config/gymConfig.json` | App/Gym branding, goals, QR prefix & centers | JSON config (`app.config.js` + `admin-web`) |
| `/assets` | App icons, adaptive Android layers, splash & Figma SVGs | PNG / SVG |

---

## 2. Environment Variables & Secrets

### Mobile App (`.env` — gitignored)
```env
EXPO_PUBLIC_SUPABASE_URL=https://dahkwygqncbcbolgancj.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=sb_publishable_Zs7RpGvCpuuyTaiMKgeizg_zDm23N5J
```
Optional keys (only if enabling those integrations):
- `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID`, `EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID`, `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`
- `EXPO_PUBLIC_FITBIT_CLIENT_ID`

### Admin Web (`admin-web/.env` — gitignored)
```env
VITE_SUPABASE_URL=https://dahkwygqncbcbolgancj.supabase.co
VITE_SUPABASE_ANON_KEY=sb_publishable_Zs7RpGvCpuuyTaiMKgeizg_zDm23N5J
```

### Supabase Edge Function Secrets (Supabase Dashboard → Edge Functions → Secrets)
- `GEMINI_API_KEY` — required for Meal Photo AI Vision (`ai-proxy`).

---

## 3. Local Development

### Mobile App
```bash
npx expo start
# Typecheck
npx tsc --noEmit
```

### Admin Web Dashboard
```bash
cd admin-web
npm install
npm run dev       # http://localhost:5173
npm run build     # tsc && vite build -> admin-web/dist
```

### B2B Landing Page
```bash
cd landing-web
npm install
npm run dev
npm run build     # tsc && vite build -> landing-web/dist
```

---

## 4. Mobile Builds (Expo EAS Build)

- **EAS Owner:** `sgowdavivek`
- **EAS Project ID:** `bf660929-9bd9-4050-b96f-0feddf8c7b52`
- **Bundle ID / Android Package:** `com.fitpulsegym.app`
- **Deep Link Scheme:** `fitpulse-gym`

### One-Time EAS Setup
```bash
npx eas-cli@latest login
npx eas-cli@latest project:info
```

### Add `.env` Variables to EAS Cloud Builds
```bash
npx eas-cli@latest env:create --name EXPO_PUBLIC_SUPABASE_URL --value "https://dahkwygqncbcbolgancj.supabase.co" --environment preview --visibility plaintext
npx eas-cli@latest env:create --name EXPO_PUBLIC_SUPABASE_ANON_KEY --value "sb_publishable_Zs7RpGvCpuuyTaiMKgeizg_zDm23N5J" --environment preview --visibility plaintext
```
*(Repeat with `--environment production` or `--environment ios-simulator` as needed.)*

### Android Builds
- **Direct-Install APK (`preview`):**
  ```bash
  npx eas-cli@latest build --platform android --profile preview
  ```
- **Google Play Store AAB (`production`):**
  ```bash
  npx eas-cli@latest build --platform android --profile production
  ```

### iOS Builds
- **Mac iOS Simulator (Free — no Apple Developer membership needed):**
  ```bash
  npx eas-cli@latest build --platform ios --profile ios-simulator
  ```
- **Physical iPhone / Ad Hoc (`preview`, requires paid Apple Developer account):**
  ```bash
  npx eas-cli@latest build --platform ios --profile preview
  ```
- **App Store / TestFlight (`production`, requires paid Apple Developer account):**
  ```bash
  npx eas-cli@latest build --platform ios --profile production
  ```

### Both Platforms Together
```bash
npx eas-cli@latest build --platform all --profile preview
```

---

## 5. Web Deployment (Vercel)

Push the repository to GitHub and create **two** Vercel projects from the same repo (configured via `admin-web/vercel.json` and `landing-web/vercel.json`):

1. **Landing Page (`landing-web`):**
   - **Root Directory:** `landing-web`
   - **Framework Preset:** `Vite`
   - **Build Command:** `npm run build` · **Output:** `dist`
   - **Env Vars:** None required

2. **Owner Admin Dashboard (`admin-web`):**
   - **Root Directory:** `admin-web`
   - **Framework Preset:** `Vite`
   - **Build Command:** `npm run build` · **Output:** `dist`
   - **Env Vars:**
     - `VITE_SUPABASE_URL` = `https://dahkwygqncbcbolgancj.supabase.co`
     - `VITE_SUPABASE_ANON_KEY` = `sb_publishable_Zs7RpGvCpuuyTaiMKgeizg_zDm23N5J`

After deploying `admin-web`, add `https://<your-admin-domain>.vercel.app/**` to **Supabase Dashboard → Authentication → URL Configuration → Redirect URLs**.

---

## 6. Supabase Backend (`pinakee` / `dahkwygqncbcbolgancj`)

### Deployed Edge Functions
- `create-member` — creates member auth accounts with temporary password + `must_change_password` flag + initial membership.
- `send-broadcast` — sends Expo push notifications (`all`, `expiring_5d`, `expiring_soon`, `inactive_5d`, `branch`) and logs to `notification_broadcasts`.
- `daily-expiry-reminders` — automated daily check for memberships expiring in 0–5 days.
- `ai-proxy` — Meal Photo Vision analysis proxy (requires `GEMINI_API_KEY` secret).

### Scheduled Cron Jobs (`pg_cron`)
- `daily-membership-expiry-sync` (`30 3 * * *` UTC / 09:00 AM IST) — marks overdue active memberships as `expired`.
- `daily-expiry-push-reminders` (`35 3 * * *` UTC / 09:05 AM IST) — triggers `daily-expiry-reminders` via `pg_net`.

### App Owner & Roles
- `super_admin` (`sgowdavivek@gmail.com`) — full access including **Branding & Config** (`public.tenants`).
- `owner` / `staff` / `trainer` — gym operations (members, plans & payments, classes & rosters, QR attendance, broadcasts) without App-level Branding access.
- `member` — mobile app access; blocked from login and QR attendance if membership is expired.
