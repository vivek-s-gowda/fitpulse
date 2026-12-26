import { Platform } from 'react-native';
import * as AppleAuthentication from 'expo-apple-authentication';
import * as AuthSession from 'expo-auth-session';
import * as WebBrowser from 'expo-web-browser';
import { Session, User } from '@supabase/supabase-js';
import { gymConfig } from '../config/gymConfig';
import { deleteSecureItem, getSecureItem, setSecureItem } from './secureStorage';
import { getSupabaseClient, isSupabaseConfigured } from './supabaseClient';

WebBrowser.maybeCompleteAuthSession();

const SESSION_KEY = `${gymConfig.appSlug.replace(/[^a-z0-9_-]/gi, '_')}_session`;

export type AuthProviderType = 'email' | 'phone' | 'google' | 'apple';

export interface AuthUser {
  id: string;
  provider: AuthProviderType;
  displayName: string;
  email?: string;
  phoneNumber?: string;
  avatarUrl?: string;
  accessToken: string;
  refreshToken?: string;
  signedInAtIso: string;
}

export interface AuthEnvStatus {
  supabaseAuthReady: boolean;
  appleAvailable: boolean;
}

function mapSupabaseSession(
  user: User,
  session: Session,
  fallbackProvider: AuthProviderType,
): AuthUser {
  const rawProvider = String(user.app_metadata?.provider || fallbackProvider);
  const provider: AuthProviderType =
    rawProvider === 'google' ||
    rawProvider === 'apple' ||
    rawProvider === 'email' ||
    rawProvider === 'phone'
      ? rawProvider
      : fallbackProvider;

  const displayName =
    (user.user_metadata?.full_name as string | undefined) ||
    (user.user_metadata?.name as string | undefined) ||
    user.phone ||
    user.email ||
    gymConfig.defaultMembership.memberName;

  return {
    id: user.id,
    provider,
    displayName,
    email: user.email ?? undefined,
    phoneNumber: user.phone ?? undefined,
    avatarUrl: (user.user_metadata?.avatar_url as string | undefined) ?? undefined,
    accessToken: session.access_token,
    refreshToken: session.refresh_token,
    signedInAtIso: new Date().toISOString(),
  };
}

export async function getAuthEnvStatus(): Promise<AuthEnvStatus> {
  const appleAvailable =
    Platform.OS === 'ios'
      ? await AppleAuthentication.isAvailableAsync().catch(() => false)
      : false;

  return {
    supabaseAuthReady: isSupabaseConfigured,
    appleAvailable,
  };
}

export async function loadSavedSession(): Promise<AuthUser | null> {
  const sb = getSupabaseClient();
  if (sb) {
    try {
      const { data } = await sb.auth.getSession();
      if (data.session?.user) {
        return mapSupabaseSession(data.session.user, data.session, 'email');
      }
    } catch {
      // Fallback to secure cache check
    }
  }
  try {
    const raw = await getSecureItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AuthUser;
    if (!parsed?.id || !parsed?.accessToken) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function persistSession(user: AuthUser): Promise<void> {
  await setSecureItem(SESSION_KEY, JSON.stringify(user));
}

export async function clearSession(): Promise<void> {
  const sb = getSupabaseClient();
  if (sb) {
    await sb.auth.signOut().catch(() => {});
  }
  await deleteSecureItem(SESSION_KEY);
}

/**
 * Email + Password Sign-In via Supabase Auth (works immediately with your Supabase project).
 */
export async function signInWithEmailPassword(params: {
  email: string;
  password: string;
}): Promise<AuthUser> {
  const email = params.email.trim().toLowerCase();
  if (!email.includes('@')) {
    throw new Error('Enter a valid email address.');
  }
  if (!params.password) {
    throw new Error('Enter your password.');
  }
  const sb = getSupabaseClient();
  if (!sb) {
    throw new Error('Supabase Auth is not configured in .env.');
  }

  const { data, error } = await sb.auth.signInWithPassword({
    email,
    password: params.password,
  });
  if (error || !data.user || !data.session) {
    throw new Error(error?.message || 'Invalid email or password.');
  }

  const authUser = mapSupabaseSession(data.user, data.session, 'email');
  await persistSession(authUser);
  return authUser;
}

/**
 * Email + Password Sign-Up via Supabase Auth (auto-creates member profile via DB trigger).
 */
export async function signUpWithEmailPassword(params: {
  fullName: string;
  email: string;
  password: string;
}): Promise<{ user: AuthUser | null; needsEmailConfirmation: boolean }> {
  const email = params.email.trim().toLowerCase();
  if (!email.includes('@')) {
    throw new Error('Enter a valid email address.');
  }
  if (params.password.length < 6) {
    throw new Error('Password must be at least 6 characters.');
  }
  const sb = getSupabaseClient();
  if (!sb) {
    throw new Error('Supabase Auth is not configured in .env.');
  }

  const { data, error } = await sb.auth.signUp({
    email,
    password: params.password,
    options: {
      data: { full_name: params.fullName.trim() || email.split('@')[0] },
    },
  });
  if (error) {
    throw new Error(error.message || 'Unable to create account.');
  }

  if (data.user && data.session) {
    const authUser = mapSupabaseSession(data.user, data.session, 'email');
    await persistSession(authUser);
    return { user: authUser, needsEmailConfirmation: false };
  }
  return { user: null, needsEmailConfirmation: true };
}

/**
 * Sends a 6-digit SMS OTP via Supabase Auth.
 */
export async function sendPhoneOtp(params: {
  countryCode: string;
  phone: string;
}): Promise<{ verificationId: string; expiresInSeconds: number }> {
  const digitsOnly = params.phone.replace(/\D/g, '');
  if (digitsOnly.length < 8 || digitsOnly.length > 12) {
    throw new Error('Enter a valid mobile number.');
  }
  const fullNumber = `${params.countryCode}${digitsOnly}`;

  const sb = getSupabaseClient();
  if (!sb) {
    throw new Error(
      'Supabase Auth is not configured. Add EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY to .env.',
    );
  }

  const { error } = await sb.auth.signInWithOtp({ phone: fullNumber });
  if (error) {
    const msg = error.message || '';
    if (
      msg.toLowerCase().includes('unsupported phone provider') ||
      msg.toLowerCase().includes('phone_provider_disabled')
    ) {
      throw new Error(
        'Phone OTP is disabled in Supabase Auth. Enable an SMS provider (Twilio, MessageBird, Vonage, or Textlocal) under Authentication → Providers → Phone, or sign in with Email.',
      );
    }
    throw new Error(msg || 'Unable to send OTP.');
  }

  return { verificationId: fullNumber, expiresInSeconds: 60 };
}

export async function verifyPhoneOtp(params: {
  countryCode: string;
  phone: string;
  code: string;
  verificationId: string;
}): Promise<AuthUser> {
  const cleanedCode = params.code.replace(/\D/g, '');
  if (cleanedCode.length !== 6) {
    throw new Error('Enter the 6-digit verification code.');
  }
  const fullNumber = `${params.countryCode}${params.phone.replace(/\D/g, '')}`;

  const sb = getSupabaseClient();
  if (!sb) {
    throw new Error('Supabase Auth is not configured.');
  }

  const { data, error } = await sb.auth.verifyOtp({
    phone: fullNumber,
    token: cleanedCode,
    type: 'sms',
  });
  if (error || !data.user || !data.session) {
    throw new Error(error?.message || 'Invalid or expired verification code.');
  }

  const authUser = mapSupabaseSession(data.user, data.session, 'phone');
  await persistSession(authUser);
  return authUser;
}

/**
 * Native iOS Sign in with Apple exchanged directly with Supabase Auth.
 */
export async function signInWithAppleNative(): Promise<AuthUser> {
  if (Platform.OS !== 'ios') {
    throw new Error('Sign in with Apple is available on iOS devices.');
  }

  const available = await AppleAuthentication.isAvailableAsync();
  if (!available) {
    throw new Error('Apple Sign-In is not available on this device.');
  }

  const credential = await AppleAuthentication.signInAsync({
    requestedScopes: [
      AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
      AppleAuthentication.AppleAuthenticationScope.EMAIL,
    ],
  });

  if (!credential.identityToken) {
    throw new Error('Apple Sign-In did not return an identity token.');
  }

  const sb = getSupabaseClient();
  if (!sb) {
    throw new Error('Supabase Auth is not configured.');
  }

  const { data, error } = await sb.auth.signInWithIdToken({
    provider: 'apple',
    token: credential.identityToken,
  });
  if (error || !data.user || !data.session) {
    throw new Error(error?.message || 'Apple Sign-In failed with Supabase Auth.');
  }

  const fullName = [credential.fullName?.givenName, credential.fullName?.familyName]
    .filter(Boolean)
    .join(' ')
    .trim();
  const authUser = mapSupabaseSession(data.user, data.session, 'apple');
  if (fullName) {
    authUser.displayName = fullName;
    sb.auth.updateUser({ data: { full_name: fullName } }).catch(() => {});
  }
  await persistSession(authUser);
  return authUser;
}

function extractParamsFromRedirectUrl(url: string): Record<string, string> {
  const result: Record<string, string> = {};
  const parts = url.split(/[?#]/);
  for (let i = 1; i < parts.length; i++) {
    const search = new URLSearchParams(parts[i]);
    search.forEach((val, key) => {
      result[key] = val;
    });
  }
  return result;
}

/**
 * Google Sign-In powered directly by Supabase Auth OAuth.
 * Uses AuthSession.makeRedirectUri without forcing a scheme so it works
 * seamlessly in BOTH Expo Go (exp://...) AND standalone builds (fitpulse-gym://...).
 */
export async function signInWithGoogleOAuth(): Promise<AuthUser> {
  const sb = getSupabaseClient();
  if (!sb) {
    throw new Error('Supabase Auth is not configured.');
  }

  const redirectTo = AuthSession.makeRedirectUri({
    path: 'auth/callback',
  });

  const { data, error } = await sb.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo,
      skipBrowserRedirect: true,
    },
  });
  if (error || !data?.url) {
    throw new Error(error?.message || 'Unable to start Google Sign-In.');
  }

  const res = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
  if (res.type !== 'success' || !res.url) {
    throw new Error(
      'Google Sign-In was cancelled or not enabled in Supabase. Verify Google provider is enabled under Authentication → Providers → Google and add the redirect URI shown in Supabase.',
    );
  }

  const params = extractParamsFromRedirectUrl(res.url);
  if (params.error_description || params.error) {
    const rawErr = params.error_description || params.error;
    if (rawErr.toLowerCase().includes('provider is not enabled')) {
      throw new Error(
        'Google Sign-In is disabled in Supabase Auth. Enable it under Authentication → Providers → Google, or sign in with Email.',
      );
    }
    throw new Error(rawErr);
  }

  if (params.access_token && params.refresh_token) {
    const { data: sessionData, error: sessionErr } = await sb.auth.setSession({
      access_token: params.access_token,
      refresh_token: params.refresh_token,
    });
    if (sessionErr || !sessionData.user || !sessionData.session) {
      throw new Error(sessionErr?.message || 'Unable to establish Supabase session.');
    }
    const authUser = mapSupabaseSession(sessionData.user, sessionData.session, 'google');
    await persistSession(authUser);
    return authUser;
  }

  if (params.code) {
    const { data: exData, error: exErr } = await sb.auth.exchangeCodeForSession(params.code);
    if (exErr || !exData.user || !exData.session) {
      throw new Error(exErr?.message || 'Unable to exchange Google auth code.');
    }
    const authUser = mapSupabaseSession(exData.user, exData.session, 'google');
    await persistSession(authUser);
    return authUser;
  }

  throw new Error('No authentication token returned from Google Sign-In.');
}
