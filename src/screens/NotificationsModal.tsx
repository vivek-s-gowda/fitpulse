import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { IconButton } from '../components/IconButton';
import { gymConfig } from '../config/gymConfig';
import { NotificationSettings } from '../services/notificationService';
import { useApp } from '../state/AppContext';
import { useTheme } from '../theme/ThemeContext';
import { fonts, radii, shadows } from '../theme/tokens';

interface NotificationsModalProps {
  visible: boolean;
  onClose: () => void;
}

const WORKOUT_HOURS = [6, 7, 8, 17, 18, 19];

export const NotificationsModal: React.FC<NotificationsModalProps> = ({
  visible,
  onClose,
}) => {
  const insets = useSafeAreaInsets();
  const { colors, isDark } = useTheme();
  const { notificationSettings, updateNotificationSettings, announcements } = useApp();

  const [draft, setDraft] = useState<NotificationSettings>(notificationSettings);
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    setSaving(true);
    try {
      const { scheduledCount } = await updateNotificationSettings(draft);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      Alert.alert(
        'Reminders Updated',
        `${scheduledCount} daily reminder${scheduledCount === 1 ? '' : 's'} scheduled on this device.`,
      );
      onClose();
    } catch (err) {
      Alert.alert(
        'Notification Permission',
        err instanceof Error
          ? err.message
          : 'Please enable notifications in device settings.',
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View
        style={[
          styles.container,
          {
            backgroundColor: colors.bg,
            paddingTop: Math.max(insets.top, 16),
            paddingBottom: Math.max(insets.bottom, 16),
          },
        ]}
      >
        <View style={styles.header}>
          <IconButton onPress={onClose} accessibilityLabel="Close notifications">
            <Ionicons name="close" size={22} color={colors.inkPrimary} />
          </IconButton>
          <Text style={[styles.headerTitle, { color: colors.inkPrimary }]}>
            Notifications
          </Text>
          <View style={{ width: 44 }} />
        </View>

        <ScrollView
          contentContainerStyle={styles.body}
          showsVerticalScrollIndicator={false}
        >
          <Text style={[styles.subtitle, { color: colors.inkMuted }]}>
            Manage workout, class booking, meal logging, and streak reminders for{' '}
            {gymConfig.gymName}.
          </Text>

          <View
            style={[
              styles.card,
              { backgroundColor: colors.card, borderColor: colors.borderSubtle },
              !isDark && shadows.card,
            ]}
          >
            <View style={styles.row}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.rowTitle, { color: colors.inkStrong }]}>
                  Daily Workout Reminder
                </Text>
                <Text style={[styles.rowSub, { color: colors.inkMuted }]}>
                  Nudge at {String(draft.workoutHour).padStart(2, '0')}:
                  {String(draft.workoutMinute).padStart(2, '0')}
                </Text>
              </View>
              <Switch
                value={draft.workoutReminderEnabled}
                onValueChange={(v) =>
                  setDraft((d) => ({ ...d, workoutReminderEnabled: v }))
                }
                trackColor={{ true: colors.primary, false: colors.border }}
              />
            </View>

            {draft.workoutReminderEnabled && (
              <View style={styles.hourGrid}>
                {WORKOUT_HOURS.map((hr) => {
                  const active = draft.workoutHour === hr;
                  const label =
                    hr < 12 ? `${hr}:30 AM` : `${hr - 12 || 12}:30 PM`;
                  return (
                    <Pressable
                      key={hr}
                      onPress={() =>
                        setDraft((d) => ({ ...d, workoutHour: hr, workoutMinute: 30 }))
                      }
                      style={[
                        styles.hourChip,
                        {
                          backgroundColor: active
                            ? colors.activePillBg
                            : colors.surfaceMuted,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.hourText,
                          {
                            color: active
                              ? colors.activePillText
                              : colors.inkPrimary,
                          },
                        ]}
                      >
                        {label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            )}

            <View style={[styles.divider, { backgroundColor: colors.borderSubtle }]} />

            <View style={styles.row}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.rowTitle, { color: colors.inkStrong }]}>
                  Meal Logging Reminder
                </Text>
                <Text style={[styles.rowSub, { color: colors.inkMuted }]}>
                  Daily nudge at 1:15 PM to snap your meal photo
                </Text>
              </View>
              <Switch
                value={draft.mealReminderEnabled}
                onValueChange={(v) =>
                  setDraft((d) => ({ ...d, mealReminderEnabled: v }))
                }
                trackColor={{ true: colors.primary, false: colors.border }}
              />
            </View>

            <View style={[styles.divider, { backgroundColor: colors.borderSubtle }]} />

            <View style={styles.row}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.rowTitle, { color: colors.inkStrong }]}>
                  Daily Burn & Recovery Check
                </Text>
                <Text style={[styles.rowSub, { color: colors.inkMuted }]}>
                  Evening progress check at 7:30 PM
                </Text>
              </View>
              <Switch
                value={draft.streakReminderEnabled}
                onValueChange={(v) =>
                  setDraft((d) => ({ ...d, streakReminderEnabled: v }))
                }
                trackColor={{ true: colors.primary, false: colors.border }}
              />
            </View>

            <View style={[styles.divider, { backgroundColor: colors.borderSubtle }]} />

            <View style={styles.row}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.rowTitle, { color: colors.inkStrong }]}>
                  Class Booking Confirmations
                </Text>
                <Text style={[styles.rowSub, { color: colors.inkMuted }]}>
                  Instant alert when you reserve a session spot
                </Text>
              </View>
              <Switch
                value={draft.classReminderEnabled}
                onValueChange={(v) =>
                  setDraft((d) => ({ ...d, classReminderEnabled: v }))
                }
                trackColor={{ true: colors.primary, false: colors.border }}
              />
            </View>
          </View>

          <Pressable
            onPress={handleSave}
            disabled={saving}
            style={[styles.saveBtn, { backgroundColor: colors.primary }]}
          >
            {saving ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <>
                <Ionicons name="notifications-outline" size={18} color="#FFFFFF" />
                <Text style={styles.saveBtnText}>Save & Schedule Reminders</Text>
              </>
            )}
          </Pressable>

          {/* Gym Announcements Inbox */}
          <View style={styles.inboxSection}>
            <Text style={[styles.inboxTitle, { color: colors.inkStrong }]}>
              Gym Announcements
            </Text>
            {announcements.length === 0 ? (
              <View
                style={[
                  styles.card,
                  { backgroundColor: colors.card, borderColor: colors.borderSubtle },
                ]}
              >
                <Text style={[styles.rowSub, { color: colors.inkMuted }]}>
                  No announcements from {gymConfig.gymName} yet.
                </Text>
              </View>
            ) : (
              announcements.slice(0, 8).map((a) => (
                <View
                  key={a.id}
                  style={[
                    styles.card,
                    { backgroundColor: colors.card, borderColor: colors.borderSubtle, gap: 6 },
                    !isDark && shadows.card,
                  ]}
                >
                  <View style={styles.inboxHeaderRow}>
                    <Text style={[styles.rowTitle, { color: colors.inkStrong, flex: 1 }]}>
                      {a.title}
                    </Text>
                    <Text style={[styles.rowSub, { color: colors.primary }]}>
                      {new Date(a.createdAtIso).toLocaleDateString([], {
                        month: 'short',
                        day: 'numeric',
                      })}
                    </Text>
                  </View>
                  <Text style={[styles.rowSub, { color: colors.inkSecondary, lineHeight: 18 }]}>
                    {a.body}
                  </Text>
                </View>
              ))
            )}
          </View>
        </ScrollView>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 24,
    paddingBottom: 14,
  },
  headerTitle: { fontFamily: fonts.bold, fontSize: 18 },
  body: { paddingHorizontal: 24, paddingBottom: 32, gap: 18 },
  subtitle: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 19 },
  card: { borderRadius: radii.card, padding: 18, gap: 16, borderWidth: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  rowTitle: { fontFamily: fonts.bold, fontSize: 15 },
  rowSub: { fontFamily: fonts.regular, fontSize: 12, marginTop: 2 },
  hourGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  hourChip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: radii.pill },
  hourText: { fontFamily: fonts.medium, fontSize: 12 },
  divider: { height: 1 },
  saveBtn: {
    height: 50,
    borderRadius: radii.pill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  saveBtnText: { fontFamily: fonts.bold, fontSize: 15, color: '#FFFFFF' },
  inboxSection: { gap: 10, marginTop: 6 },
  inboxTitle: { fontFamily: fonts.bold, fontSize: 16 },
  inboxHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});
