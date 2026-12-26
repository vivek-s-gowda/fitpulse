import React, { useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { gymConfig } from '../config/gymConfig';
import { getSupabaseClient } from '../services/supabaseClient';
import { useTheme } from '../theme/ThemeContext';
import { fonts, radii } from '../theme/tokens';

interface ForcePasswordChangeModalProps {
  visible: boolean;
  userId: string;
  onCompleted: () => void;
}

export const ForcePasswordChangeModal: React.FC<ForcePasswordChangeModalProps> = ({
  visible,
  userId,
  onCompleted,
}) => {
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);

  const handleUpdate = async () => {
    setErrorText(null);
    if (newPassword.length < 8) {
      setErrorText('New password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorText('Passwords do not match.');
      return;
    }

    const sb = getSupabaseClient();
    if (!sb) {
      setErrorText('Supabase client is not configured.');
      return;
    }

    setBusy(true);
    try {
      const { error: authErr } = await sb.auth.updateUser({
        password: newPassword,
        data: { must_change_password: false },
      });
      if (authErr) {
        setErrorText(authErr.message);
        return;
      }

      const { error: profErr } = await sb
        .from('profiles')
        .update({ must_change_password: false, updated_at: new Date().toISOString() })
        .eq('id', userId);
      if (profErr) {
        setErrorText(profErr.message);
        return;
      }

      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setNewPassword('');
      setConfirmPassword('');
      onCompleted();
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : 'Unable to update password.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={() => {}}>
      <View
        style={[
          styles.container,
          {
            backgroundColor: colors.bg,
            paddingTop: Math.max(insets.top, 24) + 24,
            paddingBottom: Math.max(insets.bottom, 24),
          },
        ]}
      >
        <View style={[styles.iconCircle, { backgroundColor: colors.primarySoft }]}>
          <Ionicons name="shield-checkmark-outline" size={32} color={colors.primary} />
        </View>
        <Text style={[styles.title, { color: colors.inkStrong }]}>
          Set Your New Password
        </Text>
        <Text style={[styles.sub, { color: colors.inkMuted }]}>
          You signed in to {gymConfig.gymName} with a temporary password. For
          your account security, please choose a new password to continue.
        </Text>

        <View style={styles.form}>
          <TextInput
            style={[
              styles.input,
              {
                borderColor: colors.border,
                color: colors.inkPrimary,
                backgroundColor: colors.surfaceSoft,
              },
            ]}
            placeholder="New password (min 8 characters)"
            placeholderTextColor={colors.inkSubtle}
            secureTextEntry
            value={newPassword}
            onChangeText={setNewPassword}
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
            placeholder="Confirm new password"
            placeholderTextColor={colors.inkSubtle}
            secureTextEntry
            value={confirmPassword}
            onChangeText={setConfirmPassword}
          />

          {errorText && (
            <View style={[styles.errorBox, { backgroundColor: colors.dangerSoft }]}>
              <Ionicons name="alert-circle-outline" size={16} color={colors.danger} />
              <Text style={[styles.errorText, { color: colors.danger }]}>
                {errorText}
              </Text>
            </View>
          )}

          <Pressable
            onPress={handleUpdate}
            disabled={busy}
            style={[styles.btn, { backgroundColor: colors.primary }]}
          >
            {busy ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.btnText}>Update Password & Continue</Text>
            )}
          </Pressable>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: 24,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 14,
  },
  iconCircle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  title: { fontFamily: fonts.bold, fontSize: 24, textAlign: 'center' },
  sub: {
    fontFamily: fonts.regular,
    fontSize: 14,
    lineHeight: 21,
    textAlign: 'center',
    marginBottom: 8,
  },
  form: { width: '100%', gap: 12 },
  input: {
    height: 50,
    borderRadius: 14,
    borderWidth: 1.5,
    paddingHorizontal: 16,
    fontFamily: fonts.medium,
    fontSize: 15,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: 12,
  },
  errorText: { flex: 1, fontFamily: fonts.medium, fontSize: 12 },
  btn: {
    height: 50,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
  },
  btnText: { fontFamily: fonts.bold, fontSize: 15, color: '#FFFFFF' },
});
