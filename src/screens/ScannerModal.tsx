import React, { useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { BarcodeScanningResult, CameraView, useCameraPermissions } from 'expo-camera';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import QRCode from 'react-native-qrcode-svg';
import { buildCenterQrPayload, gymConfig } from '../config/gymConfig';
import { isMembershipExpired } from '../services/backendSync';
import { useApp } from '../state/AppContext';
import { useTheme } from '../theme/ThemeContext';
import { fonts, radii } from '../theme/tokens';
import { AttendanceRecord } from '../types/models';
import { IconButton } from '../components/IconButton';

interface ScannerModalProps {
  visible: boolean;
  onClose: () => void;
  onRequireAuth: () => void;
}

export const ScannerModal: React.FC<ScannerModalProps> = ({
  visible,
  onClose,
  onRequireAuth,
}) => {
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const [permission, requestPermission] = useCameraPermissions();
  const { user, memberProfile, membership, remoteBranches, markAttendance, streakCount } =
    useApp();

  const isStaff = Boolean(
    memberProfile?.role && ['owner', 'super_admin', 'staff'].includes(memberProfile.role),
  );
  const planExpired = !isStaff && isMembershipExpired(membership, memberProfile?.role);
  const planInactive = !isStaff && (!membership || membership.status !== 'active');
  const planBlockedReason = planExpired
    ? `Your ${membership?.planName ?? 'membership'} plan expired on ${membership?.expiresAt ?? 'a previous date'}. Please renew your plan at the front desk (${gymConfig.supportPhone}) to mark attendance.`
    : planInactive
      ? membership?.status === 'frozen'
        ? `Your membership is currently frozen. Please reactivate at the front desk (${gymConfig.supportPhone}) to mark attendance.`
        : `No active membership plan found. Please activate or renew your plan at the front desk (${gymConfig.supportPhone}) to mark attendance.`
      : null;

  const [locked, setLocked] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [lastRecord, setLastRecord] = useState<{
    record: AttendanceRecord;
    gymName: string;
    address: string;
    synced: boolean;
  } | null>(null);
  const [showSampleQr, setShowSampleQr] = useState(false);

  const primaryCenter = gymConfig.centers[0] ?? {
    id: 'center-main',
    name: gymConfig.gymName,
    address: gymConfig.primaryBranch,
    hours: '24/7',
    distance: '0 m',
    rating: '5.0',
    dayPassPrice: '',
    amenities: ['Gym'],
  };

  const samplePayload = buildCenterQrPayload(primaryCenter);

  const handleClose = () => {
    setLocked(false);
    setSubmitting(false);
    setScanError(null);
    setLastRecord(null);
    setShowSampleQr(false);
    onClose();
  };

  const handleResetScan = () => {
    setScanError(null);
    setLocked(false);
    setSubmitting(false);
  };

  const processScan = async (rawData: string) => {
    if (locked || submitting) return;

    if (!user) {
      setScanError('Please sign in before scanning to mark attendance.');
      return;
    }

    setLocked(true);
    setSubmitting(true);
    setScanError(null);

    let centerId = '';
    let centerName = '';
    let gymLabel = gymConfig.gymName;
    let qrWindowSlot: number | undefined;
    let validFormat = false;

    try {
      const parsed = JSON.parse(rawData) as Record<string, unknown>;
      if (parsed.type === gymConfig.qrPrefix) {
        validFormat = true;
        centerId = String(parsed.centerId ?? parsed.centerCode ?? '');
        centerName = String(parsed.centerName ?? '');
        gymLabel = String(parsed.gym ?? gymConfig.gymName);
        if (typeof parsed.windowSlot === 'number') {
          qrWindowSlot = parsed.windowSlot;
        }
      }
    } catch {
      if (rawData.startsWith(`${gymConfig.qrPrefix}:`)) {
        validFormat = true;
        centerId = rawData.replace(`${gymConfig.qrPrefix}:`, '').trim();
      }
    }

    if (!validFormat) {
      setSubmitting(false);
      setScanError(
        `Invalid QR code. Please scan an official ${gymConfig.gymName} branch check-in QR.`,
      );
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
      return;
    }

    // Resolve authoritative branch details from live Supabase branches first, then config
    const liveBranch = remoteBranches.find(
      (b) => b.id === centerId || b.code === centerId,
    );
    const localBranch = gymConfig.centers.find(
      (c) => c.id === centerId || c.id === liveBranch?.code,
    );

    const resolvedId = liveBranch?.code ?? localBranch?.id ?? centerId;
    const resolvedName =
      liveBranch?.name ?? localBranch?.name ?? (centerName || primaryCenter.name);
    const resolvedAddress =
      liveBranch?.address ?? localBranch?.address ?? gymConfig.primaryBranch;

    try {
      const result = await markAttendance({
        centerId: resolvedId,
        centerName: resolvedName,
        source: 'qr',
        rawPayload: rawData,
        qrWindowSlot,
      });

      if (result.error) {
        setScanError(result.error);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
        return;
      }

      setLastRecord({
        record: result.record,
        gymName: gymLabel,
        address: resolvedAddress,
        synced: result.synced,
      });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    } catch (err) {
      setScanError(
        err instanceof Error ? err.message : 'Unable to save check-in.',
      );
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
    } finally {
      setSubmitting(false);
    }
  };

  const onBarcodeScanned = (result: BarcodeScanningResult) => {
    processScan(result.data);
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={handleClose}>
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
          <IconButton onPress={handleClose} accessibilityLabel="Close scanner">
            <Ionicons name="close" size={22} color={colors.inkPrimary} />
          </IconButton>
          <View style={{ alignItems: 'center' }}>
            <Text style={[styles.headerTitle, { color: colors.inkPrimary }]}>
              Attendance Scanner
            </Text>
            <Text style={[styles.headerSub, { color: colors.inkMuted }]}>
              {gymConfig.gymName}
            </Text>
          </View>
          <IconButton
            onPress={() => setShowSampleQr((s) => !s)}
            accessibilityLabel="Toggle branch QR"
          >
            <Ionicons
              name={showSampleQr ? 'camera-outline' : 'qr-code-outline'}
              size={20}
              color={colors.inkPrimary}
            />
          </IconButton>
        </View>

        <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
          {!user ? (
            <View style={[styles.successCard, { backgroundColor: colors.surfaceSoft }]}>
              <Ionicons name="lock-closed-outline" size={52} color={colors.primary} />
              <Text style={[styles.successTitle, { color: colors.inkStrong }]}>
                Sign In Required
              </Text>
              <Text style={[styles.authGuardText, { color: colors.inkMuted }]}>
                Please sign in to your {gymConfig.gymName} member account before
                scanning the QR code to mark attendance.
              </Text>
              <Pressable
                onPress={() => {
                  handleClose();
                  onRequireAuth();
                }}
                style={[styles.primaryBtn, { backgroundColor: colors.primary }]}
              >
                <Text style={styles.primaryBtnText}>Sign In Now</Text>
              </Pressable>
            </View>
          ) : planBlockedReason ? (
            <View style={[styles.successCard, { backgroundColor: colors.surfaceSoft }]}>
              <Ionicons name="alert-circle-outline" size={56} color="#DC2626" />
              <Text style={[styles.successTitle, { color: colors.inkStrong }]}>
                {planExpired ? 'Membership Expired' : 'Membership Inactive'}
              </Text>
              <Text style={[styles.authGuardText, { color: colors.inkMuted }]}>
                {planBlockedReason}
              </Text>
              <Pressable
                onPress={handleClose}
                style={[styles.primaryBtn, { backgroundColor: colors.primary }]}
              >
                <Text style={styles.primaryBtnText}>Close</Text>
              </Pressable>
            </View>
          ) : lastRecord ? (
            <View style={[styles.successCard, { backgroundColor: colors.surfaceSoft }]}>
              <Ionicons name="checkmark-circle" size={64} color={colors.greenDark} />
              <Text style={[styles.successTitle, { color: colors.inkStrong }]}>
                Attendance Marked!
              </Text>
              <Text style={[styles.successCenter, { color: colors.primary }]}>
                {lastRecord.record.centerName}
              </Text>
              <Text style={[styles.successTime, { color: colors.inkSecondary }]}>
                {lastRecord.gymName} · {lastRecord.address}
              </Text>
              <Text style={[styles.successTime, { color: colors.inkMuted }]}>
                {new Date(lastRecord.record.markedAtIso).toLocaleTimeString('en-US', {
                  hour: 'numeric',
                  minute: '2-digit',
                })}{' '}
                · {lastRecord.synced ? 'Synced to cloud ✓' : 'Recorded'}
              </Text>
              <View style={[styles.streakPill, { backgroundColor: colors.pastelCream }]}>
                <Ionicons name="flame" size={16} color={colors.pastelCreamText} />
                <Text style={[styles.streakText, { color: colors.pastelCreamText }]}>
                  {streakCount}-day active streak
                </Text>
              </View>
              <View style={[styles.streakPill, { backgroundColor: colors.primarySoft }]}>
                <Ionicons name="timer-outline" size={16} color={colors.primary} />
                <Text style={[styles.streakText, { color: colors.primaryDark }]}>
                  1-Hour Workout Timer Started (60:00)
                </Text>
              </View>
              <Pressable
                onPress={handleClose}
                style={[styles.primaryBtn, { backgroundColor: colors.primary }]}
              >
                <Text style={styles.primaryBtnText}>Back to Home</Text>
              </Pressable>
            </View>
          ) : showSampleQr ? (
            <View style={[styles.sampleQrCard, { backgroundColor: colors.primarySoft }]}>
              <Text style={[styles.sampleTitle, { color: colors.inkStrong }]}>
                Front-Desk Check-In QR
              </Text>
              <Text style={[styles.sampleSub, { color: colors.inkSecondary }]}>
                For live auto-rotating QR codes, display Attendance & QR inside
                the {gymConfig.appName} Admin Web Dashboard.
              </Text>
              <View style={styles.qrFrame}>
                <QRCode value={samplePayload} size={200} color="#303437" />
              </View>
              <Text style={[styles.payloadHint, { color: colors.inkMuted }]}>
                Prefix: {gymConfig.qrPrefix} · {primaryCenter.id}
              </Text>
              <Pressable
                onPress={() => setShowSampleQr(false)}
                style={[styles.darkBtn, { backgroundColor: colors.activePillBg }]}
              >
                <Ionicons name="camera-outline" size={18} color={colors.white} />
                <Text style={styles.primaryBtnText}>Back to Scanner</Text>
              </Pressable>
            </View>
          ) : (
            <>
              <View style={styles.cameraShell}>
                {!permission ? (
                  <View style={styles.permissionBox}>
                    <Text style={styles.permissionText}>Checking camera permission...</Text>
                  </View>
                ) : !permission.granted ? (
                  <View style={styles.permissionBox}>
                    <Ionicons name="camera-outline" size={44} color="#FFFFFF" />
                    <Text style={styles.permissionTitle}>Camera access needed</Text>
                    <Text style={styles.permissionText}>
                      Allow camera permission to scan the QR code displayed at{' '}
                      {gymConfig.gymName} reception.
                    </Text>
                    <Pressable
                      onPress={requestPermission}
                      style={[styles.grantBtn, { backgroundColor: colors.primary }]}
                    >
                      <Text style={styles.grantBtnText}>Enable Camera</Text>
                    </Pressable>
                  </View>
                ) : (
                  <View style={styles.cameraInner}>
                    <CameraView
                      style={StyleSheet.absoluteFill}
                      facing="back"
                      barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
                      onBarcodeScanned={locked || submitting ? undefined : onBarcodeScanned}
                    />
                    <View pointerEvents="none" style={styles.scanOverlay}>
                      {submitting ? (
                        <ActivityIndicator size="large" color="#FFFFFF" />
                      ) : (
                        <View style={styles.reticle}>
                          <View style={[styles.corner, styles.tl]} />
                          <View style={[styles.corner, styles.tr]} />
                          <View style={[styles.corner, styles.bl]} />
                          <View style={[styles.corner, styles.br]} />
                        </View>
                      )}
                      <Text style={styles.overlayHint}>
                        {submitting
                          ? 'Verifying check-in...'
                          : `Scan the ${gymConfig.gymName} reception QR`}
                      </Text>
                    </View>
                  </View>
                )}
              </View>

              {scanError && (
                <View style={[styles.errorCard, { backgroundColor: colors.dangerSoft }]}>
                  <Ionicons name="alert-circle-outline" size={20} color={colors.danger} />
                  <View style={{ flex: 1, gap: 8 }}>
                    <Text style={[styles.errorText, { color: colors.danger }]}>
                      {scanError}
                    </Text>
                    <Pressable
                      onPress={handleResetScan}
                      style={[styles.retryBtn, { backgroundColor: colors.card }]}
                    >
                      <Text style={[styles.retryText, { color: colors.inkPrimary }]}>
                        Scan Again
                      </Text>
                    </Pressable>
                  </View>
                </View>
              )}

              <View style={[styles.deskCard, { backgroundColor: colors.surfaceSoft }]}>
                <Text style={[styles.deskTitle, { color: colors.inkStrong }]}>
                  Signed in as {user.displayName}
                </Text>
                <Text style={[styles.deskSub, { color: colors.inkMuted }]}>
                  Scan the 30-second rotating QR displayed at your branch front
                  desk. Check-ins sync immediately to your owner dashboard.
                </Text>
              </View>
            </>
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
  headerTitle: { fontFamily: fonts.bold, fontSize: 17 },
  headerSub: { fontFamily: fonts.medium, fontSize: 12 },
  body: { paddingHorizontal: 24, paddingBottom: 24, gap: 18 },
  cameraShell: {
    height: 390,
    borderRadius: 28,
    overflow: 'hidden',
    backgroundColor: '#111827',
  },
  cameraInner: { flex: 1 },
  scanOverlay: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.22)',
    gap: 20,
  },
  reticle: { width: 220, height: 220, position: 'relative' },
  corner: { position: 'absolute', width: 34, height: 34, borderColor: '#FFFFFF' },
  tl: { top: 0, left: 0, borderTopWidth: 4, borderLeftWidth: 4, borderTopLeftRadius: 14 },
  tr: { top: 0, right: 0, borderTopWidth: 4, borderRightWidth: 4, borderTopRightRadius: 14 },
  bl: { bottom: 0, left: 0, borderBottomWidth: 4, borderLeftWidth: 4, borderBottomLeftRadius: 14 },
  br: { bottom: 0, right: 0, borderBottomWidth: 4, borderRightWidth: 4, borderBottomRightRadius: 14 },
  overlayHint: {
    fontFamily: fonts.medium,
    fontSize: 13,
    color: '#FFFFFF',
    backgroundColor: 'rgba(0,0,0,0.55)',
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: radii.pill,
  },
  permissionBox: {
    flex: 1,
    padding: 28,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  permissionTitle: { fontFamily: fonts.bold, fontSize: 18, color: '#FFFFFF' },
  permissionText: {
    fontFamily: fonts.regular,
    fontSize: 14,
    lineHeight: 20,
    color: '#D1D5DB',
    textAlign: 'center',
  },
  grantBtn: { marginTop: 8, paddingHorizontal: 22, paddingVertical: 12, borderRadius: radii.pill },
  grantBtnText: { fontFamily: fonts.bold, fontSize: 14, color: '#FFFFFF' },
  errorCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    padding: 16,
    borderRadius: 18,
  },
  errorText: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 19 },
  retryBtn: {
    alignSelf: 'flex-start',
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: radii.pill,
  },
  retryText: { fontFamily: fonts.bold, fontSize: 12 },
  deskCard: { borderRadius: radii.card, padding: 18, gap: 6 },
  deskTitle: { fontFamily: fonts.bold, fontSize: 14 },
  deskSub: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 19 },
  primaryBtn: {
    width: '100%',
    height: 48,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
  },
  darkBtn: {
    width: '100%',
    height: 48,
    borderRadius: radii.pill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 4,
  },
  primaryBtnText: { fontFamily: fonts.bold, fontSize: 15, color: '#FFFFFF' },
  successCard: { borderRadius: radii.card, padding: 28, alignItems: 'center', gap: 10 },
  successTitle: { fontFamily: fonts.bold, fontSize: 22 },
  successCenter: { fontFamily: fonts.bold, fontSize: 16 },
  successTime: { fontFamily: fonts.medium, fontSize: 13, textAlign: 'center' },
  authGuardText: {
    fontFamily: fonts.regular,
    fontSize: 14,
    lineHeight: 21,
    textAlign: 'center',
  },
  streakPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: radii.pill,
    marginTop: 4,
  },
  streakText: { fontFamily: fonts.bold, fontSize: 13 },
  sampleQrCard: { borderRadius: radii.card, padding: 24, alignItems: 'center', gap: 12 },
  sampleTitle: { fontFamily: fonts.bold, fontSize: 18 },
  sampleSub: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 19, textAlign: 'center' },
  qrFrame: { padding: 18, borderRadius: 22, backgroundColor: '#FFFFFF' },
  payloadHint: { fontFamily: fonts.medium, fontSize: 12 },
});
