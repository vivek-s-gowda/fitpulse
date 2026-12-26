# FitPulse — Cross-Platform Gym & Wellness App (React Native + Expo + TypeScript)

Single codebase for **Android**, **iOS**, and **Web**, built from your Figma design (`Miquido - Gym Chatbot App Concept`) with production-structured services and zero demo/mock copy.

## Features

- **Single-File Dynamic Branding:** Edit [gymConfig.json](config/gymConfig.json) to configure `appName`, `appSlug`, `gymName`, `botName`, branches, brand colors, QR prefix, default calorie goals, and AI model across the app and native config ([app.config.js](app.config.js)).
- **Authentication ([AuthScreen.tsx](src/screens/AuthScreen.tsx) & [authService.ts](src/services/authService.ts)):** Phone Number + 6-digit SMS OTP, **Continue with Google** (OAuth PKCE via `expo-auth-session`), and native **Sign in with Apple** (`expo-apple-authentication` on iOS). Sessions stored in encrypted `expo-secure-store`.
- **Health & Wearable Sync ([HealthConnectModal.tsx](src/screens/HealthConnectModal.tsx) & [healthService.ts](src/services/healthService.ts)):** Unified Apple HealthKit (iOS), Android Health Connect, and Fitbit Web API OAuth sync for steps, active burn, sleep, resting heart rate, distance, recovery score, and actionable fitness insights.
- **Notifications & Reminders ([NotificationsModal.tsx](src/screens/NotificationsModal.tsx) & [notificationService.ts](src/services/notificationService.ts)):** Local scheduled workout, meal-logging, and evening recovery reminders plus instant booking and check-in notifications via `expo-notifications`.
- **AI Meal Photo Calorie Tracker ([MealsScreen.tsx](src/screens/MealsScreen.tsx)):** Camera/gallery meal photo capture with Google Gemini Vision calorie, macro, health score, and nutrition insight analysis; day-by-day tracking with intake vs targeted burn.
- **Live AI Coach (`FitBot` — [FitBotModal.tsx](src/screens/FitBotModal.tsx)):** Google Gemini conversational coach with live member context (streak, classes, calories, meals, and synced wearable recovery data).
- **QR Attendance Scanner ([ScannerModal.tsx](src/screens/ScannerModal.tsx)):** Live `expo-camera` QR scanning, branch check-in QR viewer, attendance history, and streak tracking.
- **System-Adaptive Dark Mode ([ThemeContext.tsx](src/theme/ThemeContext.tsx)):** Automatically follows device Light/Dark preference (`userInterfaceStyle: "automatic"`) with optional manual override in Profile.

## Production Environment Variables

Copy `.env.example` to `.env` and populate your live credentials:

```bash
EXPO_PUBLIC_GEMINI_API_KEY=
EXPO_PUBLIC_AUTH_API_URL=
EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID=
EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID=
EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID=
EXPO_PUBLIC_FITBIT_CLIENT_ID=
```

> Native HealthKit (iOS) and Health Connect (Android) integrations require a development or store build (`npx eas-cli@latest build` / `npx expo run:ios` / `npx expo run:android`).

## Admin Dashboard & Supabase Backend

- **Database schema & RBAC:** Run [schema.sql](supabase/schema.sql) in your Supabase SQL Editor to create all multi-tenant tables (`tenants`, `branches`, `profiles`, `membership_plans`, `memberships`, `classes`, `bookings`, `attendance`, `meals`, `health_snapshots`, `notification_broadcasts`, `audit_logs`) with Row-Level Security and Realtime.
- **Web Admin Dashboard:** Run locally from `admin-web/`:
  ```bash
  cd /Users/viveks/Gym/admin-web
  npm run dev
  ```
  Supports Overview KPIs, Member Directory (CSV export, Freeze/Activate), **Auto-Rotating 30s Branch QR Code**, Manual Desk Check-In, Classes & Trainers Scheduler, Push Broadcasts, and Dynamic Branding synced to `config/gymConfig.json` and Supabase.

## Run Locally

```bash
cd /Users/viveks/Gym
npm start
```
