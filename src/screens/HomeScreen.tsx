import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ActivityLineChart } from '../components/ActivityLineChart';
import { IconButton } from '../components/IconButton';
import { UpcomingCard } from '../components/UpcomingCard';
import { gymConfig } from '../config/gymConfig';
import { WEEKLY_ACTIVITY_HOURS } from '../data/seedData';
import { useApp } from '../state/AppContext';
import { useTheme } from '../theme/ThemeContext';
import { fonts, radii, shadows } from '../theme/tokens';

interface HomeScreenProps {
  onOpenBot: () => void;
  onOpenScanner: () => void;
  onOpenClasses: () => void;
  onOpenMeals: () => void;
  onOpenWorkoutTimer: () => void;
  onOpenHealth: () => void;
  onOpenNotifications: () => void;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  onOpenBot,
  onOpenScanner,
  onOpenClasses,
  onOpenMeals,
  onOpenWorkoutTimer,
  onOpenHealth,
  onOpenNotifications,
}) => {
  const insets = useSafeAreaInsets();
  const { colors, isDark } = useTheme();
  const {
    user,
    classes,
    bookedClassIds,
    hasCheckedInToday,
    streakCount,
    sessionRemainingSec,
    attendance,
    todayIntakeKcal,
    dailyIntakeGoal,
    todayBurnKcal,
    dailyBurnGoal,
    healthSnapshot,
    healthInsights,
  } = useApp();
  const latestAttendance = attendance[0] ?? null;
  const [rangeLabel, setRangeLabel] = useState<'Weekly' | 'Monthly'>('Weekly');

  const upcomingClasses = useMemo(() => {
    const booked = classes.filter((c) => bookedClassIds.includes(c.id));
    if (booked.length >= 2) return booked;
    const extras = classes.filter((c) => !bookedClassIds.includes(c.id));
    return [...booked, ...extras].slice(0, 3);
  }, [classes, bookedClassIds]);

  const chartData = useMemo(() => {
    if (rangeLabel === 'Weekly') return WEEKLY_ACTIVITY_HOURS;
    return WEEKLY_ACTIVITY_HOURS.map((d) => ({
      ...d,
      hours: Math.min(5, d.hours * 1.15),
    }));
  }, [rangeLabel]);

  const intakePct = Math.min(100, Math.round((todayIntakeKcal / Math.max(dailyIntakeGoal, 1)) * 100));
  const burnPct = Math.min(100, Math.round((todayBurnKcal / Math.max(dailyBurnGoal, 1)) * 100));

  return (
    <ScrollView
      style={[styles.screen, { backgroundColor: colors.bg }]}
      contentContainerStyle={[
        styles.content,
        { paddingTop: Math.max(insets.top, 16) + 8, paddingBottom: 112 },
      ]}
      showsVerticalScrollIndicator={false}
    >
      {/* Top Nav Bar */}
      <View style={styles.topBar}>
        <IconButton onPress={onOpenClasses} accessibilityLabel="Browse classes">
          <Ionicons name="grid-outline" size={20} color={colors.inkPrimary} />
        </IconButton>

        <View style={styles.topBarRight}>
          <IconButton
            onPress={onOpenBot}
            accessibilityLabel={`Open ${gymConfig.botName}`}
          >
            <Ionicons
              name="chatbubble-ellipses-outline"
              size={20}
              color={colors.inkPrimary}
            />
          </IconButton>
          <IconButton
            onPress={onOpenNotifications}
            accessibilityLabel="Notifications"
          >
            <View>
              <Ionicons
                name="notifications-outline"
                size={20}
                color={colors.inkPrimary}
              />
              {!hasCheckedInToday && (
                <View
                  style={[
                    styles.notifDot,
                    {
                      backgroundColor: colors.ringCalories,
                      borderColor: colors.card,
                    },
                  ]}
                />
              )}
            </View>
          </IconButton>
        </View>
      </View>

      {/* Title + Dynamic App/Gym Subtitle */}
      <View style={styles.headerBlock}>
        <View style={styles.titleRow}>
          <Text style={[styles.pageTitle, { color: colors.inkPrimary }]}>Home</Text>
          <View style={[styles.brandBadge, { backgroundColor: colors.primarySoft }]}>
            <View style={[styles.brandDot, { backgroundColor: colors.primary }]} />
            <Text style={[styles.brandBadgeText, { color: colors.primaryDark }]}>
              {gymConfig.appName}
            </Text>
          </View>
        </View>
        <Text style={[styles.gymSubtitle, { color: colors.inkMuted }]}>
          {gymConfig.gymName} · {gymConfig.tagline}
        </Text>
      </View>

      {/* Quick Attendance Banner */}
      <View
        style={[
          styles.attendanceBanner,
          { backgroundColor: colors.surfaceSoft, borderColor: colors.borderSubtle },
        ]}
      >
        <View style={styles.attendanceLeft}>
          <View
            style={[
              styles.attendanceIconWrap,
              {
                backgroundColor: hasCheckedInToday
                  ? colors.greenSoft
                  : colors.primaryPill,
              },
            ]}
          >
            <Ionicons
              name={hasCheckedInToday ? 'checkmark-circle' : 'qr-code-outline'}
              size={22}
              color={hasCheckedInToday ? colors.greenDark : colors.primary}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.attendanceTitle, { color: colors.inkStrong }]}>
              {!user
                ? 'Sign in to check in'
                : hasCheckedInToday && latestAttendance
                  ? `Checked in · ${latestAttendance.centerName}`
                  : 'Scan for Attendance'}
            </Text>
            <Text style={[styles.attendanceSub, { color: colors.inkMuted }]}>
              {!user
                ? 'Account required for QR attendance'
                : sessionRemainingSec > 0
                  ? `Session active · ${String(Math.floor(sessionRemainingSec / 60)).padStart(2, '0')}:${String(sessionRemainingSec % 60).padStart(2, '0')} left`
                  : hasCheckedInToday && latestAttendance
                    ? `${new Date(latestAttendance.markedAtIso).toLocaleTimeString('en-US', {
                        hour: 'numeric',
                        minute: '2-digit',
                      })} · ${streakCount}-day streak`
                    : `${streakCount}-day streak · ${attendance.length} total visits`}
            </Text>
          </View>
        </View>

        <Pressable
          onPress={onOpenScanner}
          style={({ pressed }) => [
            styles.scanBtn,
            {
              backgroundColor: hasCheckedInToday
                ? colors.card
                : colors.activePillBg,
              borderColor: hasCheckedInToday ? colors.border : 'transparent',
              borderWidth: hasCheckedInToday ? 1 : 0,
            },
            pressed && { opacity: 0.85 },
          ]}
        >
          <Ionicons
            name="scan-outline"
            size={15}
            color={hasCheckedInToday ? colors.inkPrimary : colors.white}
          />
          <Text
            style={[
              styles.scanBtnText,
              { color: hasCheckedInToday ? colors.inkPrimary : colors.white },
            ]}
          >
            {!user ? 'Sign In' : hasCheckedInToday ? 'Scan' : 'Check In'}
          </Text>
        </Pressable>
      </View>

      {sessionRemainingSec > 0 && (
        <Pressable
          onPress={onOpenWorkoutTimer}
          style={({ pressed }) => [
            styles.sessionTimerCard,
            {
              backgroundColor: colors.greenSoft,
              borderColor: colors.greenDark,
            },
            pressed && { opacity: 0.9 },
          ]}
        >
          <View style={{ gap: 2 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Ionicons name="timer" size={16} color={colors.greenDark} />
              <Text style={[styles.sessionTimerLabel, { color: colors.greenDark }]}>
                1-HOUR WORKOUT SESSION
              </Text>
            </View>
            <Text style={[styles.sessionTimerDigits, { color: colors.inkStrong }]}>
              {String(Math.floor(sessionRemainingSec / 60)).padStart(2, '0')}:
              {String(sessionRemainingSec % 60).padStart(2, '0')}
            </Text>
          </View>
          <View style={[styles.sessionTimerPill, { backgroundColor: colors.greenDark }]}>
            <Text style={styles.sessionTimerPillText}>Open Timer</Text>
            <Ionicons name="chevron-forward" size={14} color="#FFFFFF" />
          </View>
        </Pressable>
      )}

      {/* Today's AI Meals & Targeted Burn Mini-Card */}
      <Pressable
        onPress={onOpenMeals}
        style={({ pressed }) => [
          styles.calorieSnapCard,
          { backgroundColor: colors.card, borderColor: colors.borderSubtle },
          !isDark && shadows.card,
          pressed && { opacity: 0.92 },
        ]}
      >
        <View style={styles.snapHeader}>
          <View style={styles.snapTitleRow}>
            <Ionicons name="sparkles" size={16} color={colors.primary} />
            <Text style={[styles.snapTitle, { color: colors.inkStrong }]}>
              Today’s Calories
            </Text>
          </View>
          <Text style={[styles.snapLink, { color: colors.primary }]}>
            + Meal Photo
          </Text>
        </View>
        <View style={styles.snapBars}>
          <View style={{ flex: 1, gap: 5 }}>
            <View style={styles.snapLabelRow}>
              <Text style={[styles.snapLbl, { color: colors.inkMuted }]}>Intake</Text>
              <Text style={[styles.snapVal, { color: colors.inkPrimary }]}>
                {todayIntakeKcal}/{dailyIntakeGoal}
              </Text>
            </View>
            <View style={[styles.snapTrack, { backgroundColor: colors.ringCaloriesTrack }]}>
              <View
                style={[
                  styles.snapFill,
                  { width: `${intakePct}%`, backgroundColor: colors.ringCalories },
                ]}
              />
            </View>
          </View>
          <View style={{ flex: 1, gap: 5 }}>
            <View style={styles.snapLabelRow}>
              <Text style={[styles.snapLbl, { color: colors.inkMuted }]}>Burn</Text>
              <Text style={[styles.snapVal, { color: colors.inkPrimary }]}>
                {todayBurnKcal}/{dailyBurnGoal}
              </Text>
            </View>
            <View style={[styles.snapTrack, { backgroundColor: colors.primaryTrack }]}>
              <View
                style={[
                  styles.snapFill,
                  { width: `${burnPct}%`, backgroundColor: colors.primary },
                ]}
              />
            </View>
          </View>
        </View>
      </Pressable>

      {/* Wearable / Fitness Tracker Insights Card */}
      <Pressable
        onPress={onOpenHealth}
        style={[
          styles.calorieSnapCard,
          { backgroundColor: colors.card, borderColor: colors.borderSubtle },
          !isDark && shadows.card,
        ]}
      >
        <View style={styles.snapHeader}>
          <View style={styles.snapTitleRow}>
            <Ionicons name="watch-outline" size={16} color={colors.primary} />
            <Text style={[styles.snapTitle, { color: colors.inkStrong }]}>
              {healthSnapshot
                ? `Recovery ${healthSnapshot.recoveryScore}/100`
                : 'Health & Wearables'}
            </Text>
          </View>
          <Text style={[styles.snapLink, { color: colors.primary }]}>
            {healthSnapshot ? 'View Insights' : 'Connect'}
          </Text>
        </View>
        <Text style={[styles.gymSubtitle, { color: colors.inkMuted }]}>
          {healthInsights[0]
            ? `${healthInsights[0].title} — ${healthInsights[0].detail}`
            : 'Sync Apple Health, Android Health Connect, or Fitbit for sleep, heart rate, steps & recovery insights.'}
        </Text>
      </Pressable>

      {/* Upcoming Section */}
      <View style={styles.section}>
        <View style={styles.sectionHeaderRow}>
          <Text style={[styles.sectionTitle, { color: colors.inkHeading }]}>
            Upcoming
          </Text>
          <Pressable onPress={onOpenClasses} hitSlop={8}>
            <Text style={[styles.seeAllText, { color: colors.primary }]}>
              See all
            </Text>
          </Pressable>
        </View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.upcomingScroll}
          style={styles.bleedScroll}
        >
          {upcomingClasses.map((item) => (
            <UpcomingCard
              key={item.id}
              item={item}
              isBooked={bookedClassIds.includes(item.id)}
              onPress={onOpenClasses}
            />
          ))}
        </ScrollView>
      </View>

      {/* Quick Action Pills */}
      <View style={styles.quickActionRow}>
        <Pressable
          onPress={onOpenMeals}
          style={[
            styles.quickPill,
            { backgroundColor: colors.surfaceSoft, borderColor: colors.borderSubtle },
          ]}
        >
          <Ionicons name="camera-outline" size={16} color={colors.primary} />
          <Text style={[styles.quickPillText, { color: colors.inkPrimary }]}>
            Meal AI
          </Text>
        </Pressable>
        <Pressable
          onPress={onOpenWorkoutTimer}
          style={[
            styles.quickPill,
            { backgroundColor: colors.surfaceSoft, borderColor: colors.borderSubtle },
          ]}
        >
          <Ionicons name="timer-outline" size={16} color={colors.pastelLavenderText} />
          <Text style={[styles.quickPillText, { color: colors.inkPrimary }]}>
            Rest Timer
          </Text>
        </Pressable>
        <Pressable
          onPress={onOpenBot}
          style={[
            styles.quickPill,
            { backgroundColor: colors.surfaceSoft, borderColor: colors.borderSubtle },
          ]}
        >
          <Ionicons name="sparkles-outline" size={16} color={colors.pastelCreamText} />
          <Text style={[styles.quickPillText, { color: colors.inkPrimary }]}>
            {gymConfig.botName}
          </Text>
        </Pressable>
      </View>

      {/* Gyms near you */}
      <View style={styles.section}>
        <View style={styles.sectionTitleBlock}>
          <Text style={[styles.sectionTitle, { color: colors.inkHeading }]}>
            Gyms near you
          </Text>
          <View style={styles.locationRow}>
            <Ionicons name="location" size={15} color={colors.inkMuted} />
            <Text style={[styles.locationSub, { color: colors.inkMuted }]}>
              {gymConfig.primaryBranch}
            </Text>
          </View>
        </View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.gymsScroll}
          style={styles.bleedScroll}
        >
          {gymConfig.centers.map((center) => (
            <Pressable
              key={center.id}
              onPress={onOpenScanner}
              style={({ pressed }) => [
                styles.gymCard,
                { backgroundColor: colors.card, borderColor: colors.borderSubtle },
                !isDark && shadows.card,
                pressed && { opacity: 0.9 },
              ]}
            >
              <Text
                numberOfLines={1}
                style={[styles.gymName, { color: colors.inkStrong }]}
              >
                {center.name}
              </Text>
              <View style={styles.gymMetaList}>
                <View style={styles.gymMetaRow}>
                  <Ionicons name="time-outline" size={15} color={colors.inkMuted} />
                  <Text
                    numberOfLines={1}
                    style={[styles.gymMetaText, { color: colors.inkMuted }]}
                  >
                    {center.hours}
                  </Text>
                </View>
                <View style={styles.gymMetaRow}>
                  <Ionicons name="pin-outline" size={15} color={colors.inkMuted} />
                  <Text style={[styles.gymMetaText, { color: colors.inkMuted }]}>
                    {center.distance}
                  </Text>
                </View>
                <View style={styles.gymMetaRow}>
                  <Ionicons name="star" size={15} color={colors.amberStar} />
                  <Text style={[styles.gymMetaText, { color: colors.inkMuted }]}>
                    {center.rating}
                  </Text>
                </View>
              </View>
            </Pressable>
          ))}
        </ScrollView>
      </View>

      {/* Activities Chart */}
      <View style={styles.section}>
        <View style={styles.sectionHeaderRow}>
          <Text style={[styles.sectionTitle, { color: colors.inkHeading }]}>
            Activities
          </Text>
          <Pressable
            onPress={() =>
              setRangeLabel((prev) => (prev === 'Weekly' ? 'Monthly' : 'Weekly'))
            }
            style={[styles.filterPill, { backgroundColor: colors.primaryPill }]}
          >
            <Text style={[styles.filterPillText, { color: colors.primary }]}>
              {rangeLabel}
            </Text>
            <Ionicons name="chevron-down" size={14} color={colors.primary} />
          </Pressable>
        </View>
        <View
          style={[
            styles.chartCard,
            { backgroundColor: colors.card, borderColor: colors.borderSubtle },
            !isDark && shadows.card,
          ]}
        >
          <ActivityLineChart data={chartData} highlightDay="Wed" />
        </View>
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: 24, gap: 22 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  topBarRight: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  notifDot: {
    position: 'absolute',
    right: -1,
    top: -1,
    width: 8,
    height: 8,
    borderRadius: 4,
    borderWidth: 1.5,
  },
  headerBlock: { gap: 4, marginTop: -6 },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  pageTitle: { fontFamily: fonts.bold, fontSize: 26, lineHeight: 32 },
  brandBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: radii.pill,
  },
  brandDot: { width: 7, height: 7, borderRadius: 4 },
  brandBadgeText: { fontFamily: fonts.bold, fontSize: 12 },
  gymSubtitle: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 18 },
  attendanceBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    borderRadius: radii.card,
    padding: 14,
    borderWidth: 1,
  },
  sessionTimerCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: radii.card,
    paddingHorizontal: 18,
    paddingVertical: 16,
    borderWidth: 1.5,
  },
  sessionTimerLabel: {
    fontFamily: fonts.bold,
    fontSize: 11,
    letterSpacing: 0.8,
  },
  sessionTimerDigits: {
    fontFamily: fonts.bold,
    fontSize: 36,
    lineHeight: 42,
    fontVariant: ['tabular-nums'],
  },
  sessionTimerPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: radii.pill,
  },
  sessionTimerPillText: {
    fontFamily: fonts.bold,
    fontSize: 13,
    color: '#FFFFFF',
  },
  attendanceLeft: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 },
  attendanceIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  attendanceTitle: { fontFamily: fonts.bold, fontSize: 15 },
  attendanceSub: { fontFamily: fonts.medium, fontSize: 12 },
  scanBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: radii.pill,
  },
  scanBtnText: { fontFamily: fonts.medium, fontSize: 13 },
  calorieSnapCard: {
    borderRadius: radii.card,
    padding: 16,
    gap: 12,
    borderWidth: 1,
  },
  snapHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  snapTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  snapTitle: { fontFamily: fonts.bold, fontSize: 15 },
  snapLink: { fontFamily: fonts.bold, fontSize: 12 },
  snapBars: { flexDirection: 'row', gap: 14 },
  snapLabelRow: { flexDirection: 'row', justifyContent: 'space-between' },
  snapLbl: { fontFamily: fonts.medium, fontSize: 11 },
  snapVal: { fontFamily: fonts.bold, fontSize: 11 },
  snapTrack: { height: 8, borderRadius: 6, overflow: 'hidden' },
  snapFill: { height: 8, borderRadius: 6 },
  section: { gap: 14 },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitleBlock: { gap: 6 },
  sectionTitle: { fontFamily: fonts.bold, fontSize: 18, lineHeight: 24 },
  seeAllText: { fontFamily: fonts.medium, fontSize: 13 },
  bleedScroll: { marginHorizontal: -24 },
  upcomingScroll: { paddingHorizontal: 24, paddingVertical: 12, gap: 16 },
  quickActionRow: { flexDirection: 'row', gap: 10 },
  quickPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
    paddingHorizontal: 8,
    borderRadius: radii.pill,
    borderWidth: 1,
  },
  quickPillText: { fontFamily: fonts.medium, fontSize: 12 },
  locationRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  locationSub: { fontFamily: fonts.medium, fontSize: 14, lineHeight: 20 },
  gymsScroll: { paddingHorizontal: 24, paddingVertical: 8, gap: 16 },
  gymCard: {
    width: 196,
    borderRadius: radii.card,
    padding: 20,
    gap: 12,
    borderWidth: 1,
  },
  gymName: { fontFamily: fonts.bold, fontSize: 16, lineHeight: 22 },
  gymMetaList: { gap: 8 },
  gymMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  gymMetaText: { fontFamily: fonts.medium, fontSize: 12, lineHeight: 16, flexShrink: 1 },
  filterPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingLeft: 14,
    paddingRight: 10,
    paddingVertical: 7,
    borderRadius: radii.pill,
  },
  filterPillText: { fontFamily: fonts.bold, fontSize: 12 },
  chartCard: { borderRadius: radii.card, padding: 16, borderWidth: 1 },
});
