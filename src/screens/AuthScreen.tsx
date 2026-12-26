import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as AppleAuthentication from 'expo-apple-authentication';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { gymConfig } from '../config/gymConfig';
import {
  AuthUser,
  clearSession,
  sendPhoneOtp,
  signInWithAppleNative,
  signInWithEmailPassword,
  signInWithGoogleOAuth,
  signUpWithEmailPassword,
  verifyPhoneOtp,
} from '../services/authService';
import { verifyMembershipForLogin } from '../services/backendSync';
import { useTheme } from '../theme/ThemeContext';
import { fonts, radii, shadows } from '../theme/tokens';

interface AuthScreenProps {
  onAuthenticated: (user: AuthUser) => void;
  onDismiss?: () => void;
}

const COUNTRY_CODES = ['+91', '+1', '+44', '+65', '+971'];

export const AuthScreen: React.FC<AuthScreenProps> = ({
  onAuthenticated,
  onDismiss,
}) => {
  const insets = useSafeAreaInsets();
  const { colors, isDark } = useTheme();

  const [mode, setMode] = useState<'email' | 'phone'>('email');
  const [isSignUp, setIsSignUp] = useState(false);

  // Email state
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  // Phone OTP state
  const [countryCode, setCountryCode] = useState('+91');
  const [phone, setPhone] = useState('');
  const [otpStep, setOtpStep] = useState(false);
  const [verificationId, setVerificationId] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [resendSeconds, setResendSeconds] = useState(0);

  const [loading, setLoading] = useState<'email' | 'otp' | 'google' | 'apple' | null>(null);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [infoText, setInfoText] = useState<string | null>(null);
  const [appleAvailable, setAppleAvailable] = useState(false);

  useEffect(() => {
    if (Platform.OS === 'ios') {
      AppleAuthentication.isAvailableAsync()
        .then(setAppleAvailable)
        .catch(() => setAppleAvailable(false));
    }
  }, []);

  useEffect(() => {
    if (resendSeconds <= 0) return;
    const t = setTimeout(() => setResendSeconds((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [resendSeconds]);

  const completeLoginIfPlanActive = async (authUser: AuthUser) => {
    const check = await verifyMembershipForLogin(authUser.id);
    if (!check.allowed) {
      await clearSession();
      setErrorText(
        `${check.reason ?? 'Your membership plan has expired. Please renew to sign in.'} Contact ${gymConfig.supportPhone}.`,
      );
      return;
    }
    onAuthenticated(authUser);
  };

  const handleEmailSubmit = async () => {
    setErrorText(null);
    setInfoText(null);
    setLoading('email');
    try {
      if (isSignUp) {
        const res = await signUpWithEmailPassword({ fullName, email, password });
        if (res.user) {
          await completeLoginIfPlanActive(res.user);
        } else {
          setInfoText('Account created! Check your email to confirm, then sign in.');
          setIsSignUp(false);
        }
      } else {
        const user = await signInWithEmailPassword({ email, password });
        await completeLoginIfPlanActive(user);
      }
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setLoading(null);
    }
  };

  const handleSendOtp = async () => {
    setErrorText(null);
    setInfoText(null);
    setLoading('otp');
    try {
      const res = await sendPhoneOtp({ countryCode, phone });
      setVerificationId(res.verificationId);
      setOtpStep(true);
      setResendSeconds(res.expiresInSeconds);
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : 'Unable to send OTP right now.');
    } finally {
      setLoading(null);
    }
  };

  const handleVerifyOtp = async () => {
    setErrorText(null);
    setLoading('otp');
    try {
      const user = await verifyPhoneOtp({
        countryCode,
        phone,
        code: otpCode,
        verificationId,
      });
      await completeLoginIfPlanActive(user);
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setLoading(null);
    }
  };

  const handleGoogleSignIn = async () => {
    setErrorText(null);
    setInfoText(null);
    setLoading('google');
    try {
      const user = await signInWithGoogleOAuth();
      await completeLoginIfPlanActive(user);
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : 'Google Sign-In failed.');
    } finally {
      setLoading(null);
    }
  };

  const handleAppleSignIn = async () => {
    setErrorText(null);
    setInfoText(null);
    setLoading('apple');
    try {
      const user = await signInWithAppleNative();
      await completeLoginIfPlanActive(user);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Apple Sign-In failed.';
      if (!msg.toLowerCase().includes('cancel')) {
        setErrorText(msg);
      }
    } finally {
      setLoading(null);
    }
  };

  const cycleCountryCode = () => {
    const idx = COUNTRY_CODES.indexOf(countryCode);
    setCountryCode(COUNTRY_CODES[(idx + 1) % COUNTRY_CODES.length]);
  };

  return (
    <KeyboardAvoidingView
      style={[styles.flex, { backgroundColor: colors.bg }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={[
          styles.content,
          {
            paddingTop: Math.max(insets.top, 20) + 16,
            paddingBottom: Math.max(insets.bottom, 20) + 16,
          },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {onDismiss && (
          <Pressable
            onPress={onDismiss}
            style={[
              styles.closeBtn,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
            accessibilityLabel="Close sign in"
          >
            <Ionicons name="close" size={20} color={colors.inkPrimary} />
          </Pressable>
        )}

        <View style={styles.brandBlock}>
          <View style={[styles.logoCircle, { backgroundColor: colors.primarySoft }]}>
            <Ionicons name="barbell" size={30} color={colors.primary} />
          </View>
          <Text style={[styles.appName, { color: colors.inkStrong }]}>
            {gymConfig.appName}
          </Text>
          <Text style={[styles.gymSubtitle, { color: colors.inkMuted }]}>
            Sign in to {gymConfig.gymName}
          </Text>
        </View>

        <View
          style={[
            styles.card,
            { backgroundColor: colors.card, borderColor: colors.borderSubtle },
            !isDark && shadows.card,
          ]}
        >
          {/* Method Switcher */}
          <View style={[styles.segment, { backgroundColor: colors.surfaceSoft }]}>
            {(['email', 'phone'] as const).map((tab) => {
              const active = mode === tab;
              return (
                <Pressable
                  key={tab}
                  onPress={() => {
                    setMode(tab);
                    setErrorText(null);
                    setInfoText(null);
                  }}
                  style={[styles.segmentBtn, active && { backgroundColor: colors.card }]}
                >
                  <Ionicons
                    name={tab === 'email' ? 'mail-outline' : 'call-outline'}
                    size={15}
                    color={active ? colors.primary : colors.inkMuted}
                  />
                  <Text
                    style={[
                      styles.segmentText,
                      { color: active ? colors.inkStrong : colors.inkMuted },
                    ]}
                  >
                    {tab === 'email' ? 'Email' : 'Phone OTP'}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {mode === 'email' ? (
            <View style={{ gap: 12 }}>
              <Text style={[styles.cardTitle, { color: colors.inkStrong }]}>
                {isSignUp ? 'Create Member Account' : 'Sign In with Email'}
              </Text>
              {isSignUp && (
                <TextInput
                  style={[
                    styles.input,
                    {
                      borderColor: colors.border,
                      color: colors.inkPrimary,
                      backgroundColor: colors.surfaceSoft,
                    },
                  ]}
                  value={fullName}
                  onChangeText={setFullName}
                  placeholder="Full name"
                  placeholderTextColor={colors.inkSubtle}
                />
              )}
              <TextInput
                style={[
                  styles.input,
                  {
                    borderColor: colors.border,
                    color: colors.inkPrimary,
                    backgroundColor: colors.surfaceSoft,
                  },
                ]}
                value={email}
                onChangeText={setEmail}
                placeholder="you@example.com"
                placeholderTextColor={colors.inkSubtle}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
              />
              <TextInput
                style={[
                  styles.input,
                  {
                    borderColor: colors.border,
                    color: colors.inkPrimary,
                    backgroundColor: colors.surfaceSoft,
                  },
                ]}
                value={password}
                onChangeText={setPassword}
                placeholder="Password"
                placeholderTextColor={colors.inkSubtle}
                secureTextEntry
              />

              {errorText && (
                <View style={[styles.errorBox, { backgroundColor: colors.dangerSoft }]}>
                  <Ionicons name="alert-circle-outline" size={16} color={colors.danger} />
                  <Text style={[styles.errorText, { color: colors.danger }]}>
                    {errorText}
                  </Text>
                </View>
              )}

              {infoText && (
                <View style={[styles.errorBox, { backgroundColor: colors.greenSoft }]}>
                  <Ionicons name="checkmark-circle-outline" size={16} color={colors.greenDark} />
                  <Text style={[styles.errorText, { color: colors.greenDark }]}>
                    {infoText}
                  </Text>
                </View>
              )}

              <Pressable
                onPress={handleEmailSubmit}
                disabled={loading !== null}
                style={[styles.primaryBtn, { backgroundColor: colors.primary }]}
              >
                {loading === 'email' ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.primaryBtnText}>
                    {isSignUp ? 'Create Account' : 'Sign In'}
                  </Text>
                )}
              </Pressable>

              <Pressable
                onPress={() => {
                  setIsSignUp((v) => !v);
                  setErrorText(null);
                  setInfoText(null);
                }}
                style={{ alignSelf: 'center', marginTop: 2 }}
              >
                <Text style={[styles.linkText, { color: colors.primary }]}>
                  {isSignUp ? 'Already have an account? Sign In' : 'New here? Create an account'}
                </Text>
              </Pressable>
            </View>
          ) : (
            <View style={{ gap: 12 }}>
              <Text style={[styles.cardTitle, { color: colors.inkStrong }]}>
                {otpStep ? 'Enter Verification Code' : 'Continue with Phone'}
              </Text>
              <Text style={[styles.cardSub, { color: colors.inkMuted }]}>
                {otpStep
                  ? `We sent a 6-digit code to ${countryCode} ${phone}`
                  : 'Receive a one-time passcode via SMS'}
              </Text>

              {!otpStep ? (
                <View style={styles.phoneRow}>
                  <Pressable
                    onPress={cycleCountryCode}
                    style={[
                      styles.codePicker,
                      { backgroundColor: colors.surfaceSoft, borderColor: colors.border },
                    ]}
                  >
                    <Text style={[styles.codeText, { color: colors.inkPrimary }]}>
                      {countryCode}
                    </Text>
                    <Ionicons name="chevron-down" size={14} color={colors.inkMuted} />
                  </Pressable>
                  <TextInput
                    style={[
                      styles.phoneInput,
                      {
                        borderColor: colors.border,
                        color: colors.inkPrimary,
                        backgroundColor: colors.surfaceSoft,
                      },
                    ]}
                    value={phone}
                    onChangeText={setPhone}
                    placeholder="Mobile number"
                    placeholderTextColor={colors.inkSubtle}
                    keyboardType="phone-pad"
                    maxLength={12}
                  />
                </View>
              ) : (
                <View style={{ gap: 10 }}>
                  <TextInput
                    style={[
                      styles.otpInput,
                      {
                        borderColor: colors.primary,
                        color: colors.inkStrong,
                        backgroundColor: colors.surfaceSoft,
                      },
                    ]}
                    value={otpCode}
                    onChangeText={setOtpCode}
                    placeholder="• • • • • •"
                    placeholderTextColor={colors.inkSubtle}
                    keyboardType="number-pad"
                    maxLength={6}
                    textAlign="center"
                  />
                  <View style={styles.otpMetaRow}>
                    <Pressable
                      onPress={() => {
                        setOtpStep(false);
                        setOtpCode('');
                        setErrorText(null);
                      }}
                    >
                      <Text style={[styles.linkText, { color: colors.inkMuted }]}>
                        Change number
                      </Text>
                    </Pressable>
                    <Pressable
                      disabled={resendSeconds > 0 || loading !== null}
                      onPress={handleSendOtp}
                    >
                      <Text
                        style={[
                          styles.linkText,
                          { color: resendSeconds > 0 ? colors.inkSubtle : colors.primary },
                        ]}
                      >
                        {resendSeconds > 0 ? `Resend in ${resendSeconds}s` : 'Resend OTP'}
                      </Text>
                    </Pressable>
                  </View>
                </View>
              )}

              {errorText && (
                <View style={[styles.errorBox, { backgroundColor: colors.dangerSoft }]}>
                  <Ionicons name="alert-circle-outline" size={16} color={colors.danger} />
                  <Text style={[styles.errorText, { color: colors.danger }]}>
                    {errorText}
                  </Text>
                </View>
              )}

              <Pressable
                onPress={otpStep ? handleVerifyOtp : handleSendOtp}
                disabled={loading !== null}
                style={[styles.primaryBtn, { backgroundColor: colors.primary }]}
              >
                {loading === 'otp' ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.primaryBtnText}>
                    {otpStep ? 'Verify & Sign In' : 'Send OTP'}
                  </Text>
                )}
              </Pressable>
            </View>
          )}
        </View>

        <View style={styles.dividerRow}>
          <View style={[styles.dividerLine, { backgroundColor: colors.border }]} />
          <Text style={[styles.dividerText, { color: colors.inkMuted }]}>OR</Text>
          <View style={[styles.dividerLine, { backgroundColor: colors.border }]} />
        </View>

        <View style={styles.socialStack}>
          <Pressable
            onPress={handleGoogleSignIn}
            disabled={loading !== null}
            style={[
              styles.socialBtn,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            {loading === 'google' ? (
              <ActivityIndicator color={colors.inkPrimary} />
            ) : (
              <>
                <Ionicons name="logo-google" size={20} color="#EA4335" />
                <Text style={[styles.socialText, { color: colors.inkPrimary }]}>
                  Continue with Google
                </Text>
              </>
            )}
          </Pressable>

          {Platform.OS === 'ios' && appleAvailable ? (
            <AppleAuthentication.AppleAuthenticationButton
              buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
              buttonStyle={
                isDark
                  ? AppleAuthentication.AppleAuthenticationButtonStyle.WHITE
                  : AppleAuthentication.AppleAuthenticationButtonStyle.BLACK
              }
              cornerRadius={radii.pill}
              style={styles.appleButton}
              onPress={handleAppleSignIn}
            />
          ) : (
            <Pressable
              onPress={() =>
                Alert.alert(
                  'Apple Sign-In',
                  'Sign in with Apple is available natively on iOS devices.',
                )
              }
              style={[
                styles.socialBtn,
                { backgroundColor: isDark ? '#F8FAFC' : '#111827', borderColor: 'transparent' },
              ]}
            >
              <Ionicons
                name="logo-apple"
                size={20}
                color={isDark ? '#111827' : '#FFFFFF'}
              />
              <Text
                style={[styles.socialText, { color: isDark ? '#111827' : '#FFFFFF' }]}
              >
                Continue with Apple
              </Text>
            </Pressable>
          )}
        </View>

        <Text style={[styles.legalText, { color: colors.inkSubtle }]}>
          By continuing, you agree to {gymConfig.gymName}’s Terms of Service and
          Privacy Policy.
        </Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { paddingHorizontal: 24, gap: 20, flexGrow: 1, justifyContent: 'center' },
  closeBtn: {
    alignSelf: 'flex-end',
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandBlock: { alignItems: 'center', gap: 6 },
  logoCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  appName: { fontFamily: fonts.bold, fontSize: 28, lineHeight: 34 },
  gymSubtitle: { fontFamily: fonts.medium, fontSize: 14 },
  card: { borderRadius: radii.card, padding: 20, gap: 14, borderWidth: 1 },
  segment: { flexDirection: 'row', padding: 4, borderRadius: radii.pill, gap: 4 },
  segmentBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    borderRadius: radii.pill,
  },
  segmentText: { fontFamily: fonts.bold, fontSize: 13 },
  cardTitle: { fontFamily: fonts.bold, fontSize: 17 },
  cardSub: { fontFamily: fonts.regular, fontSize: 13, marginTop: -6 },
  input: {
    height: 50,
    borderRadius: 14,
    borderWidth: 1.5,
    paddingHorizontal: 16,
    fontFamily: fonts.medium,
    fontSize: 15,
  },
  phoneRow: { flexDirection: 'row', gap: 10 },
  codePicker: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 14,
    height: 50,
    borderRadius: 14,
    borderWidth: 1.5,
  },
  codeText: { fontFamily: fonts.bold, fontSize: 15 },
  phoneInput: {
    flex: 1,
    height: 50,
    borderRadius: 14,
    borderWidth: 1.5,
    paddingHorizontal: 16,
    fontFamily: fonts.medium,
    fontSize: 16,
  },
  otpInput: {
    height: 56,
    borderRadius: 14,
    borderWidth: 1.5,
    fontFamily: fonts.bold,
    fontSize: 24,
    letterSpacing: 8,
  },
  otpMetaRow: { flexDirection: 'row', justifyContent: 'space-between' },
  linkText: { fontFamily: fonts.bold, fontSize: 13 },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    padding: 12,
    borderRadius: 12,
  },
  errorText: { flex: 1, fontFamily: fonts.medium, fontSize: 12, lineHeight: 17 },
  primaryBtn: {
    height: 50,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: { fontFamily: fonts.bold, fontSize: 15, color: '#FFFFFF' },
  dividerRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  dividerLine: { flex: 1, height: 1 },
  dividerText: { fontFamily: fonts.bold, fontSize: 12 },
  socialStack: { gap: 12 },
  socialBtn: {
    height: 52,
    borderRadius: radii.pill,
    borderWidth: 1.5,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  socialText: { fontFamily: fonts.bold, fontSize: 15 },
  appleButton: { width: '100%', height: 52 },
  legalText: {
    fontFamily: fonts.regular,
    fontSize: 12,
    lineHeight: 17,
    textAlign: 'center',
    marginTop: 4,
  },
});
