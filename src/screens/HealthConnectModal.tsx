import React, { useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { IconButton } from '../components/IconButton';
import { HealthProvider } from '../services/healthService';
import { useApp } from '../state/AppContext';
import { useTheme } from '../theme/ThemeContext';
import { fonts, radii, shadows } from '../theme/tokens';

interface HealthConnectModalProps {
  visible: boolean;
  onClose: () => void;
}

const PROVIDER_META: {
  key: HealthProvider;
  title: string;
  subtitle: string;
  icon: keyof typeof Ionicons.glyphMap;
  tint: string;
}[] = [
  ...(Platform.OS === 'ios'
    ? [
        {
          key: 'apple_health' as HealthProvider,
          title: 'Apple Health',
          subtitle: 'Steps, Active Energy, Sleep, Heart Rate via HealthKit',
          icon: 'heart' as keyof typeof Ionicons.glyphMap,
          tint: '#FF3B30',
        },
      ]
    : [
        {
          key: 'health_connect' as HealthProvider,
          title: 'Android Health Connect',
          subtitle: 'Unified Google Fit & wearable metrics on Android',
          icon: 'fitness' as keyof typeof Ionicons.glyphMap,
          tint: '#34A853',
        },
      ]),
  {
    key: 'fitbit',
    title: 'Fitbit',
    subtitle: 'Sync steps, sleep stages, resting HR & active zone minutes',
    icon: 'watch-outline',
    tint: '#00B0B9',
  },
];

export const HealthConnectModal: React.FC<HealthConnectModalProps> = ({
  visible,
  onClose,
}) => {
  const insets = useSafeAreaInsets();
  const { colors, isDark } = useTheme();
  const {
    healthSnapshot,
    healthInsights,
    syncHealthProvider,
    disconnectHealthTracker,
  } = useApp();

  const [busyProvider, setBusyProvider] = useState<HealthProvider | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);

  const handleConnect = async (provider: HealthProvider) => {
    setStatusError(null);
    setBusyProvider(provider);
    try {
      await syncHealthProvider(provider);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    } catch (err) {
      setStatusError(
        err instanceof Error
          ? err.message
          : 'Unable to sync fitness tracker data.',
      );
    } finally {
      setBusyProvider(null);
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
          <IconButton onPress={onClose} accessibilityLabel="Close health apps">
            <Ionicons name="close" size={22} color={colors.inkPrimary} />
          </IconButton>
          <Text style={[styles.headerTitle, { color: colors.inkPrimary }]}>
            Health & Wearables
          </Text>
          <View style={{ width: 44 }} />
        </View>

        <ScrollView
          contentContainerStyle={styles.body}
          showsVerticalScrollIndicator={false}
        >
          {healthSnapshot && (
            <View
              style={[
                styles.summaryCard,
                { backgroundColor: colors.primarySoft },
              ]}
            >
              <View style={styles.summaryHeader}>
                <Text style={[styles.summaryTitle, { color: colors.inkStrong }]}>
                  Recovery Score: {healthSnapshot.recoveryScore}/100
                </Text>
                <Pressable onPress={disconnectHealthTracker}>
                  <Text style={[styles.disconnectText, { color: colors.danger }]}>
                    Disconnect
                  </Text>
                </Pressable>
              </View>
              <Text style={[styles.syncedMeta, { color: colors.inkMuted }]}>
                Source: {healthSnapshot.provider.replace('_', ' ')} · Synced{' '}
                {new Date(healthSnapshot.syncedAtIso).toLocaleTimeString('en-US', {
                  hour: 'numeric',
                  minute: '2-digit',
                })}
              </Text>
              <View style={styles.metricsGrid}>
                <View style={[styles.metricBox, { backgroundColor: colors.card }]}>
                  <Text style={[styles.metricVal, { color: colors.inkStrong }]}>
                    {healthSnapshot.steps.toLocaleString()}
                  </Text>
                  <Text style={[styles.metricLbl, { color: colors.inkMuted }]}>
                    Steps
                  </Text>
                </View>
                <View style={[styles.metricBox, { backgroundColor: colors.card }]}>
                  <Text style={[styles.metricVal, { color: colors.inkStrong }]}>
                    {healthSnapshot.activeCalories}
                  </Text>
                  <Text style={[styles.metricLbl, { color: colors.inkMuted }]}>
                    Active kcal
                  </Text>
                </View>
                <View style={[styles.metricBox, { backgroundColor: colors.card }]}>
                  <Text style={[styles.metricVal, { color: colors.inkStrong }]}>
                    {healthSnapshot.sleepMinutes
                      ? `${(healthSnapshot.sleepMinutes / 60).toFixed(1)}h`
                      : '—'}
                  </Text>
                  <Text style={[styles.metricLbl, { color: colors.inkMuted }]}>
                    Sleep
                  </Text>
                </View>
                <View style={[styles.metricBox, { backgroundColor: colors.card }]}>
                  <Text style={[styles.metricVal, { color: colors.inkStrong }]}>
                    {healthSnapshot.restingHeartRate || '—'}
                  </Text>
                  <Text style={[styles.metricLbl, { color: colors.inkMuted }]}>
                    Resting HR
                  </Text>
                </View>
              </View>
            </View>
          )}

          <Text style={[styles.sectionTitle, { color: colors.inkHeading }]}>
            Connect Fitness Trackers
          </Text>

          {PROVIDER_META.map((p) => {
            const isConnected = healthSnapshot?.provider === p.key;
            const loading = busyProvider === p.key;
            return (
              <View
                key={p.key}
                style={[
                  styles.providerCard,
                  {
                    backgroundColor: colors.card,
                    borderColor: colors.borderSubtle,
                  },
                  !isDark && shadows.card,
                ]}
              >
                <View style={[styles.iconWrap, { backgroundColor: `${p.tint}1A` }]}>
                  <Ionicons name={p.icon} size={22} color={p.tint} />
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={[styles.providerTitle, { color: colors.inkStrong }]}>
                    {p.title}
                  </Text>
                  <Text style={[styles.providerSub, { color: colors.inkMuted }]}>
                    {p.subtitle}
                  </Text>
                </View>
                <Pressable
                  onPress={() => handleConnect(p.key)}
                  disabled={busyProvider !== null}
                  style={[
                    styles.connectBtn,
                    {
                      backgroundColor: isConnected
                        ? colors.greenSoft
                        : colors.primary,
                    },
                  ]}
                >
                  {loading ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Text
                      style={[
                        styles.connectBtnText,
                        { color: isConnected ? colors.greenDark : '#FFFFFF' },
                      ]}
                    >
                      {isConnected ? 'Sync' : 'Connect'}
                    </Text>
                  )}
                </Pressable>
              </View>
            );
          })}

          {statusError && (
            <View
              style={[styles.errorBox, { backgroundColor: colors.dangerSoft }]}
            >
              <Ionicons
                name="information-circle-outline"
                size={18}
                color={colors.danger}
              />
              <Text style={[styles.errorText, { color: colors.danger }]}>
                {statusError}
              </Text>
            </View>
          )}

          {healthInsights.length > 0 && (
            <View style={{ gap: 10 }}>
              <Text style={[styles.sectionTitle, { color: colors.inkHeading }]}>
                Actionable Insights
              </Text>
              {healthInsights.map((ins) => (
                <View
                  key={ins.id}
                  style={[
                    styles.insightCard,
                    { backgroundColor: colors.surfaceSoft },
                  ]}
                >
                  <Ionicons
                    name={
                      ins.tone === 'positive'
                        ? 'checkmark-circle-outline'
                        : ins.tone === 'warning'
                          ? 'alert-circle-outline'
                          : 'bulb-outline'
                    }
                    size={20}
                    color={
                      ins.tone === 'positive'
                        ? colors.greenDark
                        : ins.tone === 'warning'
                          ? colors.pastelCreamText
                          : colors.primary
                    }
                  />
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={[styles.insightTitle, { color: colors.inkStrong }]}>
                      {ins.title}
                    </Text>
                    <Text style={[styles.insightDetail, { color: colors.inkSecondary }]}>
                      {ins.detail}
                    </Text>
                  </View>
                </View>
              ))}
            </View>
          )}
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
  body: { paddingHorizontal: 24, paddingBottom: 32, gap: 16 },
  summaryCard: { borderRadius: radii.card, padding: 18, gap: 10 },
  summaryHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  summaryTitle: { fontFamily: fonts.bold, fontSize: 17 },
  disconnectText: { fontFamily: fonts.bold, fontSize: 12 },
  syncedMeta: { fontFamily: fonts.medium, fontSize: 12, textTransform: 'capitalize' },
  metricsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 4 },
  metricBox: { width: '47%', borderRadius: 16, padding: 14, gap: 2 },
  metricVal: { fontFamily: fonts.bold, fontSize: 20 },
  metricLbl: { fontFamily: fonts.medium, fontSize: 12 },
  sectionTitle: { fontFamily: fonts.bold, fontSize: 17, marginTop: 4 },
  providerCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: radii.card,
    padding: 16,
    borderWidth: 1,
  },
  iconWrap: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  providerTitle: { fontFamily: fonts.bold, fontSize: 15 },
  providerSub: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 16 },
  connectBtn: {
    minWidth: 78,
    height: 36,
    paddingHorizontal: 14,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  connectBtnText: { fontFamily: fonts.bold, fontSize: 12 },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    padding: 14,
    borderRadius: 14,
  },
  errorText: { flex: 1, fontFamily: fonts.medium, fontSize: 12, lineHeight: 18 },
  insightCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    padding: 14,
    borderRadius: radii.cardSm,
  },
  insightTitle: { fontFamily: fonts.bold, fontSize: 14 },
  insightDetail: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 18 },
});
