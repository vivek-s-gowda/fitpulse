import React, { useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CalorieBarChart } from '../components/CalorieBarChart';
import { ProgressRings } from '../components/ProgressRings';
import { getCurrentWeekDays, WEEKLY_CALORIES } from '../data/seedData';
import { useApp } from '../state/AppContext';
import { useTheme } from '../theme/ThemeContext';
import { fonts, radii, shadows } from '../theme/tokens';

const iconFlame = require('../../assets/figma/icon-flame.svg');
const iconExercises = require('../../assets/figma/icon-exercises.svg');

interface StatsScreenProps {
  onOpenScanner: () => void;
  onOpenHealth: () => void;
}

export const StatsScreen: React.FC<StatsScreenProps> = ({
  onOpenScanner,
  onOpenHealth,
}) => {
  const insets = useSafeAreaInsets();
  const { colors, isDark } = useTheme();
  const {
    attendance,
    workoutLogs,
    bodyMetrics,
    addBodyMetric,
    personalRecords,
    addPersonalRecord,
    streakCount,
    todayIntakeKcal,
    dailyIntakeGoal,
    todayBurnKcal,
    dailyStepGoal,
    healthSnapshot,
    healthInsights,
  } = useApp();
  const week = useMemo(() => getCurrentWeekDays(), []);
  const [activeDay, setActiveDay] = useState(week.todayKey);
  const [metricModalOpen, setMetricModalOpen] = useState(false);
  const [prModalOpen, setPrModalOpen] = useState(false);
  const [weightInput, setWeightInput] = useState('');
  const [bodyFatInput, setBodyFatInput] = useState('');
  const [waistInput, setWaistInput] = useState('');
  const [prExercise, setPrExercise] = useState('Bench Press');
  const [prWeight, setPrWeight] = useState('');
  const [prReps, setPrReps] = useState('1');

  const latestMetric = bodyMetrics[0];

  const handleSaveMetric = () => {
    const w = weightInput.trim() ? Number(weightInput) : undefined;
    const bf = bodyFatInput.trim() ? Number(bodyFatInput) : undefined;
    const wst = waistInput.trim() ? Number(waistInput) : undefined;
    if (!w && !bf && !wst) return;
    addBodyMetric({ weightKg: w, bodyFatPct: bf, waistCm: wst });
    setWeightInput('');
    setBodyFatInput('');
    setWaistInput('');
    setMetricModalOpen(false);
  };

  const handleSavePr = () => {
    const kg = Number(prWeight);
    const reps = Number(prReps) || 1;
    if (!prExercise.trim() || !kg) return;
    addPersonalRecord({ exerciseName: prExercise.trim(), weightKg: kg, reps });
    setPrWeight('');
    setPrReps('1');
    setPrModalOpen(false);
  };

  const totalExercises = workoutLogs.length;
  const activeMinutes =
    healthSnapshot?.activeMinutes ??
    workoutLogs.length * 12 + attendance.length * 45;
  const totalTimeLabel =
    activeMinutes >= 60
      ? `${Math.floor(activeMinutes / 60)}h ${activeMinutes % 60}m`
      : `${activeMinutes}m`;

  return (
    <ScrollView
      style={[styles.screen, { backgroundColor: colors.bg }]}
      contentContainerStyle={[
        styles.content,
        { paddingTop: Math.max(insets.top, 16) + 12, paddingBottom: 112 },
      ]}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.titleBlock}>
        <Text style={[styles.pageTitle, { color: colors.inkPrimary }]}>
          Statistics
        </Text>
        <Text style={[styles.monthText, { color: colors.inkPrimary }]}>
          {week.monthLabel}
        </Text>
      </View>

      <View style={[styles.calendarStrip, { backgroundColor: colors.surfaceSoft }]}>
        {week.days.map((d) => {
          const isActive = d.key === activeDay;
          return (
            <Pressable
              key={d.key}
              onPress={() => setActiveDay(d.key)}
              style={styles.dayCol}
            >
              <Text style={[styles.dayLetter, { color: colors.primary }]}>
                {d.short}
              </Text>
              <View
                style={[
                  styles.datePill,
                  isActive && { backgroundColor: colors.activePillBg },
                ]}
              >
                <Text
                  style={[
                    styles.dateNum,
                    { color: isActive ? colors.activePillText : colors.inkSubtle },
                  ]}
                >
                  {d.dateNum}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </View>

      {/* Overview */}
      <View style={styles.section}>
        <Text style={[styles.sectionTitle, { color: colors.inkHeading }]}>
          Overview
        </Text>
        <View style={styles.overviewRow}>
          <View
            style={[
              styles.statCard,
              { backgroundColor: colors.card, borderColor: colors.borderSubtle },
              !isDark && shadows.card,
            ]}
          >
            <View
              style={[
                styles.statIconCircle,
                { backgroundColor: colors.primaryPill },
              ]}
            >
              <Image source={iconFlame} style={styles.svgIconSm} contentFit="contain" />
            </View>
            <View>
              <Text style={[styles.statValue, { color: colors.inkPrimary }]}>
                {todayBurnKcal}
              </Text>
              <Text style={[styles.statLabel, { color: colors.inkMuted }]}>
                Cal Burnt
              </Text>
            </View>
          </View>

          <View
            style={[
              styles.statCard,
              { backgroundColor: colors.card, borderColor: colors.borderSubtle },
              !isDark && shadows.card,
            ]}
          >
            <View
              style={[
                styles.statIconCircle,
                { backgroundColor: colors.primaryPill },
              ]}
            >
              <Ionicons name="time-outline" size={16} color={colors.primary} />
            </View>
            <View>
              <Text style={[styles.statValue, { color: colors.inkPrimary }]}>
                {totalTimeLabel}
              </Text>
              <Text style={[styles.statLabel, { color: colors.inkMuted }]}>
                Total Time
              </Text>
            </View>
          </View>

          <View
            style={[
              styles.statCard,
              { backgroundColor: colors.card, borderColor: colors.borderSubtle },
              !isDark && shadows.card,
            ]}
          >
            <View
              style={[
                styles.statIconCircle,
                { backgroundColor: colors.primaryPill },
              ]}
            >
              <Image
                source={iconExercises}
                style={styles.svgIconFull}
                contentFit="contain"
              />
            </View>
            <View>
              <Text style={[styles.statValue, { color: colors.inkPrimary }]}>
                {totalExercises}
              </Text>
              <Text style={[styles.statLabel, { color: colors.inkMuted }]}>
                Exercises
              </Text>
            </View>
          </View>
        </View>
      </View>

      {/* Daily progress */}
      <View style={styles.section}>
        <View style={styles.sectionHeaderRow}>
          <Text style={[styles.sectionTitle, { color: colors.inkHeading }]}>
            Daily progress
          </Text>
          <Pressable
            onPress={onOpenHealth}
            style={[styles.weeklyChip, { backgroundColor: colors.primaryPill }]}
          >
            <Ionicons name="watch-outline" size={14} color={colors.primary} />
            <Text style={[styles.weeklyChipText, { color: colors.primary }]}>
              {healthSnapshot ? 'Synced' : 'Connect'}
            </Text>
          </Pressable>
        </View>
        <ProgressRings
          sleepHoursText={
            healthSnapshot && healthSnapshot.sleepMinutes > 0
              ? `${Math.floor(healthSnapshot.sleepMinutes / 60)}h ${healthSnapshot.sleepMinutes % 60}m`
              : '—'
          }
          sleepProgress={
            healthSnapshot && healthSnapshot.sleepMinutes > 0
              ? healthSnapshot.sleepMinutes / 480
              : 0
          }
          calories={todayIntakeKcal}
          caloriesGoal={dailyIntakeGoal}
          steps={healthSnapshot?.steps ?? 0}
          stepsGoal={dailyStepGoal}
        />
        {healthInsights.length > 0 && (
          <View
            style={[
              styles.streakRow,
              { backgroundColor: colors.primarySoft, alignItems: 'flex-start' },
            ]}
          >
            <Ionicons name="bulb-outline" size={18} color={colors.primary} />
            <Text
              style={[
                styles.streakText,
                { color: colors.inkPrimary, flex: 1 },
              ]}
            >
              <Text style={styles.streakBold}>{healthInsights[0].title}: </Text>
              {healthInsights[0].detail}
            </Text>
          </View>
        )}
      </View>

      {/* Calories Bar Chart */}
      <View style={styles.section}>
        <View style={styles.sectionHeaderRow}>
          <Text style={[styles.sectionTitle, { color: colors.inkHeading }]}>
            Calories Burned
          </Text>
          <View style={[styles.weeklyChip, { backgroundColor: colors.primaryPill }]}>
            <Text style={[styles.weeklyChipText, { color: colors.primary }]}>
              Weekly
            </Text>
            <Ionicons name="chevron-down" size={14} color={colors.primary} />
          </View>
        </View>
        <View
          style={[
            styles.chartCard,
            { backgroundColor: colors.card, borderColor: colors.borderSubtle },
            !isDark && shadows.card,
          ]}
        >
          <CalorieBarChart data={WEEKLY_CALORIES} activeDay={activeDay} />
        </View>
      </View>

      {/* Body Measurements & Personal Records */}
      <View style={styles.section}>
        <View style={styles.sectionHeaderRow}>
          <Text style={[styles.sectionTitle, { color: colors.inkHeading }]}>
            Body & Personal Records
          </Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Pressable
              onPress={() => setMetricModalOpen(true)}
              style={[styles.weeklyChip, { backgroundColor: colors.primaryPill }]}
            >
              <Ionicons name="body-outline" size={14} color={colors.primary} />
              <Text style={[styles.weeklyChipText, { color: colors.primary }]}>
                + Body
              </Text>
            </Pressable>
            <Pressable
              onPress={() => setPrModalOpen(true)}
              style={[styles.weeklyChip, { backgroundColor: colors.primaryPill }]}
            >
              <Ionicons name="trophy-outline" size={14} color={colors.primary} />
              <Text style={[styles.weeklyChipText, { color: colors.primary }]}>
                + PR
              </Text>
            </Pressable>
          </View>
        </View>
        <View style={styles.overviewRow}>
          <View
            style={[
              styles.statCard,
              { backgroundColor: colors.card, borderColor: colors.borderSubtle },
              !isDark && shadows.card,
            ]}
          >
            <Text style={[styles.statValue, { color: colors.inkStrong }]}>
              {latestMetric?.weightKg ? `${latestMetric.weightKg} kg` : '—'}
            </Text>
            <Text style={[styles.statLabel, { color: colors.inkMuted }]}>
              Weight {latestMetric?.bodyFatPct ? `· ${latestMetric.bodyFatPct}% BF` : ''}
            </Text>
          </View>
          <View
            style={[
              styles.statCard,
              { backgroundColor: colors.card, borderColor: colors.borderSubtle },
              !isDark && shadows.card,
            ]}
          >
            <Text style={[styles.statValue, { color: colors.inkStrong }]}>
              {personalRecords[0]
                ? `${personalRecords[0].weightKg}kg × ${personalRecords[0].reps}`
                : '—'}
            </Text>
            <Text style={[styles.statLabel, { color: colors.inkMuted }]} numberOfLines={1}>
              {personalRecords[0] ? `PR: ${personalRecords[0].exerciseName}` : 'No PR logged'}
            </Text>
          </View>
        </View>
      </View>

      {/* Attendance History */}
      <View style={styles.section}>
        <View style={styles.sectionHeaderRow}>
          <Text style={[styles.sectionTitle, { color: colors.inkHeading }]}>
            Attendance History
          </Text>
          <Pressable
            onPress={onOpenScanner}
            style={[styles.scanLink, { backgroundColor: colors.primaryPill }]}
          >
            <Ionicons name="qr-code-outline" size={14} color={colors.primary} />
            <Text style={[styles.scanLinkText, { color: colors.primary }]}>
              Scan Now
            </Text>
          </Pressable>
        </View>
        <View style={[styles.streakRow, { backgroundColor: colors.pastelCream }]}>
          <Ionicons name="flame" size={18} color={colors.pastelCreamText} />
          <Text style={[styles.streakText, { color: colors.pastelCreamText }]}>
            Current streak: <Text style={styles.streakBold}>{streakCount} days</Text> · {attendance.length} check-ins
          </Text>
        </View>
        <View style={styles.attList}>
          {attendance.slice(0, 5).map((rec) => {
            const dt = new Date(rec.markedAtIso);
            return (
              <View
                key={rec.id}
                style={[styles.attRow, { backgroundColor: colors.surfaceSoft }]}
              >
                <View style={[styles.attDot, { backgroundColor: colors.greenSoft }]}>
                  <Ionicons name="checkmark" size={14} color={colors.greenDark} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.attCenter, { color: colors.inkPrimary }]}>
                    {rec.centerName}
                  </Text>
                  <Text style={[styles.attMeta, { color: colors.inkMuted }]}>
                    {dt.toLocaleDateString('en-US', {
                      weekday: 'short',
                      month: 'short',
                      day: 'numeric',
                    })}{' '}
                    at{' '}
                    {dt.toLocaleTimeString('en-US', {
                      hour: 'numeric',
                      minute: '2-digit',
                    })}
                  </Text>
                </View>
                <View
                  style={[
                    styles.sourceBadge,
                    { backgroundColor: colors.card, borderColor: colors.border },
                  ]}
                >
                  <Text style={[styles.sourceText, { color: colors.inkSecondary }]}>
                    {rec.source === 'qr' ? 'QR' : 'DESK'}
                  </Text>
                </View>
              </View>
            );
          })}
        </View>
      </View>

      <Modal visible={metricModalOpen} transparent animationType="fade">
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: colors.card }]}>
            <Text style={[styles.sectionTitle, { color: colors.inkStrong }]}>
              Log Body Measurements
            </Text>
            <TextInput
              style={[styles.modalInput, { color: colors.inkPrimary, borderColor: colors.border }]}
              placeholder="Weight (kg) e.g. 74.5"
              placeholderTextColor={colors.inkMuted}
              keyboardType="decimal-pad"
              value={weightInput}
              onChangeText={setWeightInput}
            />
            <TextInput
              style={[styles.modalInput, { color: colors.inkPrimary, borderColor: colors.border }]}
              placeholder="Body Fat (%) e.g. 16.5"
              placeholderTextColor={colors.inkMuted}
              keyboardType="decimal-pad"
              value={bodyFatInput}
              onChangeText={setBodyFatInput}
            />
            <TextInput
              style={[styles.modalInput, { color: colors.inkPrimary, borderColor: colors.border }]}
              placeholder="Waist (cm) e.g. 81"
              placeholderTextColor={colors.inkMuted}
              keyboardType="decimal-pad"
              value={waistInput}
              onChangeText={setWaistInput}
            />
            <View style={styles.modalBtns}>
              <Pressable onPress={() => setMetricModalOpen(false)} style={styles.modalCancel}>
                <Text style={{ color: colors.inkMuted, fontFamily: fonts.medium }}>Cancel</Text>
              </Pressable>
              <Pressable
                onPress={handleSaveMetric}
                style={[styles.modalSave, { backgroundColor: colors.primary }]}
              >
                <Text style={{ color: '#fff', fontFamily: fonts.bold }}>Save</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      <Modal visible={prModalOpen} transparent animationType="fade">
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: colors.card }]}>
            <Text style={[styles.sectionTitle, { color: colors.inkStrong }]}>
              Log Personal Record (PR)
            </Text>
            <TextInput
              style={[styles.modalInput, { color: colors.inkPrimary, borderColor: colors.border }]}
              placeholder="Exercise e.g. Squat, Bench Press"
              placeholderTextColor={colors.inkMuted}
              value={prExercise}
              onChangeText={setPrExercise}
            />
            <TextInput
              style={[styles.modalInput, { color: colors.inkPrimary, borderColor: colors.border }]}
              placeholder="Weight (kg) e.g. 100"
              placeholderTextColor={colors.inkMuted}
              keyboardType="decimal-pad"
              value={prWeight}
              onChangeText={setPrWeight}
            />
            <TextInput
              style={[styles.modalInput, { color: colors.inkPrimary, borderColor: colors.border }]}
              placeholder="Reps e.g. 5"
              placeholderTextColor={colors.inkMuted}
              keyboardType="number-pad"
              value={prReps}
              onChangeText={setPrReps}
            />
            <View style={styles.modalBtns}>
              <Pressable onPress={() => setPrModalOpen(false)} style={styles.modalCancel}>
                <Text style={{ color: colors.inkMuted, fontFamily: fonts.medium }}>Cancel</Text>
              </Pressable>
              <Pressable
                onPress={handleSavePr}
                style={[styles.modalSave, { backgroundColor: colors.primary }]}
              >
                <Text style={{ color: '#fff', fontFamily: fonts.bold }}>Save PR</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: 24, gap: 26 },
  titleBlock: { gap: 8 },
  pageTitle: { fontFamily: fonts.bold, fontSize: 24, lineHeight: 32 },
  monthText: { fontFamily: fonts.medium, fontSize: 14, lineHeight: 20 },
  calendarStrip: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginHorizontal: -24,
    paddingHorizontal: 36,
    paddingVertical: 20,
  },
  dayCol: { alignItems: 'center', gap: 10 },
  dayLetter: { fontFamily: fonts.medium, fontSize: 14 },
  datePill: {
    minWidth: 32,
    height: 30,
    borderRadius: radii.dayPill,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  dateNum: { fontFamily: fonts.medium, fontSize: 14 },
  section: { gap: 16 },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: { fontFamily: fonts.bold, fontSize: 18, lineHeight: 24 },
  overviewRow: { flexDirection: 'row', gap: 12 },
  statCard: { flex: 1, borderRadius: radii.card, padding: 14, gap: 12, borderWidth: 1 },
  statIconCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  svgIconSm: { width: 14, height: 16 },
  svgIconFull: { width: 32, height: 32 },
  statValue: { fontFamily: fonts.bold, fontSize: 14, lineHeight: 20 },
  statLabel: { fontFamily: fonts.medium, fontSize: 11, lineHeight: 15 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    padding: 24,
  },
  modalCard: { borderRadius: radii.card, padding: 20, gap: 12 },
  modalInput: {
    height: 46,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    fontFamily: fonts.regular,
    fontSize: 14,
  },
  modalBtns: { flexDirection: 'row', justifyContent: 'flex-end', gap: 12, marginTop: 4 },
  modalCancel: { paddingHorizontal: 14, paddingVertical: 10 },
  modalSave: { paddingHorizontal: 20, paddingVertical: 10, borderRadius: radii.pill },
  weeklyChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingLeft: 14,
    paddingRight: 10,
    paddingVertical: 7,
    borderRadius: radii.pill,
  },
  weeklyChipText: { fontFamily: fonts.bold, fontSize: 12 },
  chartCard: { borderRadius: radii.card, padding: 16, borderWidth: 1 },
  scanLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radii.pill,
  },
  scanLinkText: { fontFamily: fonts.bold, fontSize: 12 },
  streakRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: radii.cardSm,
  },
  streakText: { fontFamily: fonts.medium, fontSize: 13 },
  streakBold: { fontFamily: fonts.bold },
  attList: { gap: 10 },
  attRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: radii.cardSm,
  },
  attDot: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  attCenter: { fontFamily: fonts.bold, fontSize: 14 },
  attMeta: { fontFamily: fonts.medium, fontSize: 12 },
  sourceBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radii.pill,
    borderWidth: 1,
  },
  sourceText: { fontFamily: fonts.bold, fontSize: 10 },
});
