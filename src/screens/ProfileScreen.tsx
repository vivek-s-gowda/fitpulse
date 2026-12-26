import React, { useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import QRCode from 'react-native-qrcode-svg';
import * as Haptics from 'expo-haptics';
import { gymConfig } from '../config/gymConfig';
import { useApp } from '../state/AppContext';
import { useTheme } from '../theme/ThemeContext';
import { fonts, radii, shadows } from '../theme/tokens';
import { ThemePreference } from '../types/models';
import { IconButton } from '../components/IconButton';

interface ProfileScreenProps {
  onOpenScanner: () => void;
  onOpenBot: () => void;
  onOpenWorkoutTimer: () => void;
  onOpenHealth: () => void;
  onOpenNotifications: () => void;
  onOpenAuth: () => void;
}

const THEME_OPTIONS: { key: ThemePreference; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { key: 'system', label: 'System', icon: 'phone-portrait-outline' },
  { key: 'light', label: 'Light', icon: 'sunny-outline' },
  { key: 'dark', label: 'Dark', icon: 'moon-outline' },
];

export const ProfileScreen: React.FC<ProfileScreenProps> = ({
  onOpenScanner,
  onOpenBot,
  onOpenWorkoutTimer,
  onOpenHealth,
  onOpenNotifications,
  onOpenAuth,
}) => {
  const insets = useSafeAreaInsets();
  const { colors, isDark } = useTheme();
  const {
    user,
    memberProfile,
    membership,
    signOut,
    attendance,
    streakCount,
    bookedClassIds,
    classes,
    themePreference,
    setThemePreference,
    healthSnapshot,
  } = useApp();
  const [passModalVisible, setPassModalVisible] = useState(false);

  const booked = classes.filter((c) => bookedClassIds.includes(c.id));

  const displayName = user
    ? memberProfile?.fullName || user.displayName || user.email || user.phoneNumber || 'Member'
    : 'Guest';
  const displaySub = user
    ? memberProfile?.email || memberProfile?.phoneNumber || user.email || user.phoneNumber || gymConfig.gymName
    : `Sign in to access ${gymConfig.gymName}`;
  const memberCode = user
    ? memberProfile?.memberCode || `FP-${user.id.slice(0, 8).toUpperCase()}`
    : '—';
  const planLabel = user
    ? membership?.planName || 'Standard Member'
    : '—';
  const validTillLabel = user && membership?.expiresAt
    ? new Date(membership.expiresAt).toLocaleDateString('en-US', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      })
    : user
      ? 'No active expiry'
      : '—';
  const statusLabel = user
    ? (membership?.status || (memberProfile?.role === 'owner' ? 'owner' : 'active')).toUpperCase()
    : 'SIGNED OUT';

  const memberQrPayload = user
    ? JSON.stringify({
        type: 'MEMBER_PASS',
        app: gymConfig.appName,
        gym: gymConfig.gymName,
        memberId: memberCode,
        userId: user.id,
        memberName: displayName,
      })
    : '';

  return (
    <ScrollView
      style={[styles.screen, { backgroundColor: colors.bg }]}
      contentContainerStyle={[
        styles.content,
        { paddingTop: Math.max(insets.top, 16) + 12, paddingBottom: 112 },
      ]}
      showsVerticalScrollIndicator={false}
    >
      <Text style={[styles.pageTitle, { color: colors.inkPrimary }]}>Profile</Text>

      {/* Member Pass Hero Card */}
      <View style={[styles.memberCard, { backgroundColor: isDark ? '#1B2430' : '#303437' }]}>
        <View style={styles.memberTop}>
          <View style={[styles.avatarCircle, { backgroundColor: user ? colors.primary : '#475569' }]}>
            <Text style={styles.avatarInitials}>
              {user
                ? displayName
                    .split(' ')
                    .map((p) => p[0])
                    .join('')
                    .slice(0, 2)
                    .toUpperCase()
                : 'G'}
            </Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.memberName}>{displayName}</Text>
            <Text style={styles.memberGym}>{displaySub}</Text>
          </View>
          <View
            style={[
              styles.tierBadge,
              !user && { backgroundColor: 'rgba(148, 163, 184, 0.2)' },
            ]}
          >
            <Text style={[styles.tierText, !user && { color: '#CBD5E1' }]}>
              {statusLabel}
            </Text>
          </View>
        </View>

        <View style={styles.memberDivider} />

        <View style={styles.memberMetaRow}>
          <View>
            <Text style={styles.metaLabel}>PLAN</Text>
            <Text style={styles.metaVal}>{planLabel}</Text>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={styles.metaLabel}>VALID TILL</Text>
            <Text style={styles.metaVal}>{validTillLabel}</Text>
          </View>
        </View>

        <View style={styles.miniStats}>
          <View style={styles.miniStatBox}>
            <Text style={styles.miniVal}>{streakCount}</Text>
            <Text style={styles.miniLbl}>Day Streak</Text>
          </View>
          <View style={styles.miniStatBox}>
            <Text style={styles.miniVal}>{attendance.length}</Text>
            <Text style={styles.miniLbl}>Check-Ins</Text>
          </View>
          <View style={styles.miniStatBox}>
            <Text style={styles.miniVal}>{booked.length}</Text>
            <Text style={styles.miniLbl}>Booked</Text>
          </View>
        </View>
      </View>

      {/* Appearance Selector (follows device preference by default) */}
      <View
        style={[
          styles.sectionCard,
          { backgroundColor: colors.card, borderColor: colors.borderSubtle },
          !isDark && shadows.card,
        ]}
      >
        <View style={styles.sectionCardHeader}>
          <Ionicons name="contrast-outline" size={18} color={colors.primary} />
          <Text style={[styles.sectionCardTitle, { color: colors.inkStrong }]}>
            Appearance ({isDark ? 'Dark' : 'Light'})
          </Text>
        </View>
        <View style={[styles.segmentRow, { backgroundColor: colors.surfaceSoft }]}>
          {THEME_OPTIONS.map((opt) => {
            const active = themePreference === opt.key;
            return (
              <Pressable
                key={opt.key}
                onPress={() => {
                  setThemePreference(opt.key);
                  Haptics.selectionAsync().catch(() => {});
                }}
                style={[
                  styles.segmentBtn,
                  active && { backgroundColor: colors.card },
                ]}
              >
                <Ionicons
                  name={opt.icon}
                  size={15}
                  color={active ? colors.primary : colors.inkMuted}
                />
                <Text
                  style={[
                    styles.segmentText,
                    { color: active ? colors.inkStrong : colors.inkMuted },
                  ]}
                >
                  {opt.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* Quick Actions */}
      <View style={styles.actionsGrid}>
        <Pressable
          onPress={onOpenScanner}
          style={[
            styles.actionCard,
            { backgroundColor: colors.card, borderColor: colors.borderSubtle },
            !isDark && shadows.card,
          ]}
        >
          <View style={[styles.actionIcon, { backgroundColor: colors.primaryPill }]}>
            <Ionicons name="scan-outline" size={20} color={colors.primary} />
          </View>
          <Text style={[styles.actionTitle, { color: colors.inkStrong }]}>
            Scan Attendance
          </Text>
          <Text style={[styles.actionSub, { color: colors.inkMuted }]}>
            Mark today’s entry
          </Text>
        </Pressable>

        <Pressable
          onPress={() => {
            if (!user) {
              onOpenAuth();
              return;
            }
            setPassModalVisible(true);
          }}
          style={[
            styles.actionCard,
            { backgroundColor: colors.card, borderColor: colors.borderSubtle },
            !isDark && shadows.card,
          ]}
        >
          <View
            style={[styles.actionIcon, { backgroundColor: colors.pastelLavender }]}
          >
            <Ionicons
              name="qr-code-outline"
              size={20}
              color={colors.pastelLavenderText}
            />
          </View>
          <Text style={[styles.actionTitle, { color: colors.inkStrong }]}>
            Member Pass QR
          </Text>
          <Text style={[styles.actionSub, { color: colors.inkMuted }]}>
            {user ? memberCode : 'Sign in required'}
          </Text>
        </Pressable>
      </View>

      {/* Utility Rows */}
      <View style={[styles.menuCard, { backgroundColor: colors.surfaceSoft }]}>
        <Pressable onPress={onOpenHealth} style={styles.menuRow}>
          <Ionicons name="watch-outline" size={20} color={colors.primary} />
          <View style={{ flex: 1 }}>
            <Text style={[styles.menuLabel, { color: colors.inkPrimary }]}>
              Health & Wearables
            </Text>
            <Text
              style={[
                styles.menuSub,
                { color: healthSnapshot ? colors.greenDark : colors.inkMuted },
              ]}
            >
              {healthSnapshot
                ? `Connected: ${healthSnapshot.provider.replace('_', ' ')}`
                : 'Apple Health, Health Connect, Fitbit'}
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.inkSubtle} />
        </Pressable>
        <View style={[styles.rowDivider, { backgroundColor: colors.border }]} />
        <Pressable onPress={onOpenNotifications} style={styles.menuRow}>
          <Ionicons name="notifications-outline" size={20} color={colors.inkPrimary} />
          <Text style={[styles.menuLabel, { flex: 1, color: colors.inkPrimary }]}>
            Notifications & Reminders
          </Text>
          <Ionicons name="chevron-forward" size={18} color={colors.inkSubtle} />
        </Pressable>
        <View style={[styles.rowDivider, { backgroundColor: colors.border }]} />
        <Pressable onPress={onOpenBot} style={styles.menuRow}>
          <Ionicons
            name="chatbubble-ellipses-outline"
            size={20}
            color={colors.inkPrimary}
          />
          <Text style={[styles.menuLabel, { flex: 1, color: colors.inkPrimary }]}>
            Chat with {gymConfig.botName}
          </Text>
          <Ionicons name="chevron-forward" size={18} color={colors.inkSubtle} />
        </Pressable>
        <View style={[styles.rowDivider, { backgroundColor: colors.border }]} />
        <Pressable onPress={onOpenWorkoutTimer} style={styles.menuRow}>
          <Ionicons name="timer-outline" size={20} color={colors.inkPrimary} />
          <Text style={[styles.menuLabel, { flex: 1, color: colors.inkPrimary }]}>
            Workout Logger & Rest Timer
          </Text>
          <Ionicons name="chevron-forward" size={18} color={colors.inkSubtle} />
        </Pressable>
        <View style={[styles.rowDivider, { backgroundColor: colors.border }]} />
        <Pressable
          onPress={() => {
            if (user) {
              signOut();
            } else {
              onOpenAuth();
            }
          }}
          style={styles.menuRow}
        >
          <Ionicons
            name={user ? 'log-out-outline' : 'log-in-outline'}
            size={20}
            color={user ? colors.danger : colors.primary}
          />
          <Text
            style={[
              styles.menuLabel,
              { flex: 1, color: user ? colors.danger : colors.primary },
            ]}
          >
            {user ? `Sign Out (${user.provider})` : 'Sign In (Phone OTP / Google / Apple)'}
          </Text>
          <Ionicons name="chevron-forward" size={18} color={colors.inkSubtle} />
        </Pressable>
      </View>

      {/* Member Digital QR Modal */}
      <Modal
        visible={passModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setPassModalVisible(false)}
      >
        <View style={[styles.modalBackdrop, { backgroundColor: colors.overlayBg }]}>
          <View style={[styles.modalCard, { backgroundColor: colors.card }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.inkStrong }]}>
                {gymConfig.gymName}
              </Text>
              <IconButton onPress={() => setPassModalVisible(false)}>
                <Ionicons name="close" size={20} color={colors.inkPrimary} />
              </IconButton>
            </View>
            <Text style={[styles.modalSub, { color: colors.primary }]}>
              {planLabel}
            </Text>
            <View style={styles.qrBox}>
              {memberQrPayload ? (
                <QRCode value={memberQrPayload} size={190} color="#303437" />
              ) : null}
            </View>
            <Text style={[styles.qrMemberId, { color: colors.inkPrimary }]}>
              {memberCode}
            </Text>
            <Text style={[styles.modalHint, { color: colors.inkMuted }]}>
              Show this pass at the {gymConfig.primaryBranch} front desk.
            </Text>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: 24, gap: 20 },
  pageTitle: { fontFamily: fonts.bold, fontSize: 24, lineHeight: 32 },
  memberCard: { borderRadius: radii.card, padding: 20, gap: 16 },
  memberTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatarCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitials: { fontFamily: fonts.bold, fontSize: 17, color: '#FFFFFF' },
  memberName: { fontFamily: fonts.bold, fontSize: 18, color: '#FFFFFF' },
  memberGym: { fontFamily: fonts.medium, fontSize: 13, color: '#CBD5E1' },
  tierBadge: {
    backgroundColor: 'rgba(76, 212, 113, 0.18)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radii.pill,
  },
  tierText: { fontFamily: fonts.bold, fontSize: 10, color: '#4CD471', letterSpacing: 0.6 },
  memberDivider: { height: 1, backgroundColor: 'rgba(255,255,255,0.12)' },
  memberMetaRow: { flexDirection: 'row', justifyContent: 'space-between' },
  metaLabel: { fontFamily: fonts.bold, fontSize: 10, color: '#94A3B8', letterSpacing: 0.5 },
  metaVal: { fontFamily: fonts.medium, fontSize: 13, color: '#FFFFFF', marginTop: 2 },
  miniStats: { flexDirection: 'row', gap: 10 },
  miniStatBox: {
    flex: 1,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 16,
    paddingVertical: 10,
    alignItems: 'center',
  },
  miniVal: { fontFamily: fonts.bold, fontSize: 18, color: '#FFFFFF' },
  miniLbl: { fontFamily: fonts.medium, fontSize: 11, color: '#CBD5E1' },
  sectionCard: { borderRadius: radii.card, padding: 16, gap: 12, borderWidth: 1 },
  sectionCardHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  sectionCardTitle: { fontFamily: fonts.bold, fontSize: 15 },
  segmentRow: { flexDirection: 'row', padding: 4, borderRadius: radii.pill, gap: 4 },
  segmentBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 9,
    borderRadius: radii.pill,
  },
  segmentText: { fontFamily: fonts.bold, fontSize: 12 },
  actionsGrid: { flexDirection: 'row', gap: 14 },
  actionCard: { flex: 1, borderRadius: radii.card, padding: 18, gap: 8, borderWidth: 1 },
  actionIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionTitle: { fontFamily: fonts.bold, fontSize: 15 },
  actionSub: { fontFamily: fonts.medium, fontSize: 12 },
  menuCard: { borderRadius: radii.card, paddingHorizontal: 18 },
  menuRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 15 },
  menuLabel: { fontFamily: fonts.medium, fontSize: 15 },
  menuSub: { fontFamily: fonts.medium, fontSize: 12, marginTop: 1 },
  rowDivider: { height: 1 },
  configCard: { borderRadius: radii.card, padding: 18, gap: 10 },
  configHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  configHeaderText: { fontFamily: fonts.bold, fontSize: 13 },
  configRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  configKey: { fontFamily: fonts.medium, fontSize: 13 },
  configVal: { fontFamily: fonts.bold, fontSize: 13, flexShrink: 1, textAlign: 'right' },
  modalBackdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  modalCard: {
    width: '100%',
    maxWidth: 360,
    borderRadius: radii.card,
    padding: 24,
    alignItems: 'center',
    gap: 12,
  },
  modalHeader: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  modalTitle: { fontFamily: fonts.bold, fontSize: 18 },
  modalSub: { fontFamily: fonts.medium, fontSize: 13, alignSelf: 'flex-start', marginTop: -8 },
  qrBox: { padding: 16, borderRadius: 20, backgroundColor: '#FFFFFF' },
  qrMemberId: { fontFamily: fonts.bold, fontSize: 15, letterSpacing: 1 },
  modalHint: { fontFamily: fonts.regular, fontSize: 12, textAlign: 'center' },
  aiExplain: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 19 },
  apiInput: {
    height: 46,
    borderRadius: 14,
    borderWidth: 1.5,
    paddingHorizontal: 14,
    fontFamily: fonts.medium,
    fontSize: 14,
  },
  modalBtnRow: { flexDirection: 'row', gap: 10 },
  modalBtn: {
    flex: 1,
    height: 46,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBtnText: { fontFamily: fonts.bold, fontSize: 14 },
});
