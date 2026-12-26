import React, { useMemo, useState } from 'react';
import {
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
import { gymConfig } from '../config/gymConfig';
import { CLASS_CATEGORIES, getCurrentWeekDays } from '../data/seedData';
import { useApp } from '../state/AppContext';
import { useTheme } from '../theme/ThemeContext';
import { fonts, radii, shadows } from '../theme/tokens';
import { ClassCategory } from '../types/models';

interface ClassesScreenProps {
  onOpenWorkoutTimer: () => void;
  onOpenScanner: () => void;
}

export const ClassesScreen: React.FC<ClassesScreenProps> = ({
  onOpenWorkoutTimer,
  onOpenScanner,
}) => {
  const insets = useSafeAreaInsets();
  const { colors, isDark } = useTheme();
  const { classes, bookedClassIds, waitlistedClassIds, toggleBookClass } = useApp();
  const week = useMemo(() => getCurrentWeekDays(), []);
  const [selectedDay, setSelectedDay] = useState<string>('All');
  const [selectedCategory, setSelectedCategory] = useState<ClassCategory>('All');

  const filtered = useMemo(() => {
    return classes.filter((c) => {
      const catOk = selectedCategory === 'All' || c.category === selectedCategory;
      const dayOk = selectedDay === 'All' || c.dayKey === selectedDay;
      return catOk && dayOk;
    });
  }, [classes, selectedCategory, selectedDay]);

  const handleToggle = (id: string) => {
    toggleBookClass(id);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
  };

  return (
    <ScrollView
      style={[styles.screen, { backgroundColor: colors.bg }]}
      contentContainerStyle={[
        styles.content,
        { paddingTop: Math.max(insets.top, 16) + 8, paddingBottom: 112 },
      ]}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.headerRow}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.pageTitle, { color: colors.inkPrimary }]}>
            Classes
          </Text>
          <Text style={[styles.subtitle, { color: colors.inkMuted }]}>
            Cult-style group sessions at {gymConfig.gymName}
          </Text>
        </View>
        <View style={styles.headerActions}>
          <IconButton onPress={onOpenWorkoutTimer} accessibilityLabel="Workout timer">
            <Ionicons name="timer-outline" size={20} color={colors.inkPrimary} />
          </IconButton>
          <IconButton onPress={onOpenScanner} accessibilityLabel="Scan QR attendance">
            <Ionicons name="qr-code-outline" size={20} color={colors.inkPrimary} />
          </IconButton>
        </View>
      </View>

      {/* Weekly Calendar Strip */}
      <View style={[styles.calendarStrip, { backgroundColor: colors.surfaceSoft }]}>
        <Pressable onPress={() => setSelectedDay('All')} style={styles.dayItem}>
          <Text style={[styles.dayLetter, { color: colors.primary }]}>ALL</Text>
          <View
            style={[
              styles.dateBadge,
              selectedDay === 'All' && { backgroundColor: colors.activePillBg },
            ]}
          >
            <Text
              style={[
                styles.dateNum,
                {
                  color:
                    selectedDay === 'All'
                      ? colors.activePillText
                      : colors.inkSubtle,
                },
              ]}
            >
              7d
            </Text>
          </View>
        </Pressable>
        {week.days.map((d) => {
          const active = selectedDay === d.key;
          return (
            <Pressable
              key={d.key}
              onPress={() => setSelectedDay(d.key)}
              style={styles.dayItem}
            >
              <Text style={[styles.dayLetter, { color: colors.primary }]}>
                {d.short}
              </Text>
              <View
                style={[
                  styles.dateBadge,
                  active && { backgroundColor: colors.activePillBg },
                ]}
              >
                <Text
                  style={[
                    styles.dateNum,
                    { color: active ? colors.activePillText : colors.inkSubtle },
                  ]}
                >
                  {d.dateNum}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </View>

      {/* Category Chips */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.bleedScroll}
        contentContainerStyle={styles.chipRow}
      >
        {CLASS_CATEGORIES.map((cat) => {
          const active = selectedCategory === cat;
          return (
            <Pressable
              key={cat}
              onPress={() => setSelectedCategory(cat)}
              style={[
                styles.catChip,
                {
                  backgroundColor: active
                    ? colors.activePillBg
                    : colors.surfaceMuted,
                },
              ]}
            >
              <Text
                style={[
                  styles.catChipText,
                  { color: active ? colors.activePillText : colors.inkHeading },
                ]}
              >
                {cat}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {/* Class Cards */}
      <View style={styles.list}>
        {filtered.length === 0 ? (
          <View style={[styles.emptyCard, { backgroundColor: colors.surfaceSoft }]}>
            <Ionicons name="calendar-outline" size={28} color={colors.inkSubtle} />
            <Text style={[styles.emptyTitle, { color: colors.inkMuted }]}>
              No classes match this filter
            </Text>
            <Pressable
              onPress={() => {
                setSelectedCategory('All');
                setSelectedDay('All');
              }}
              style={[styles.resetBtn, { backgroundColor: colors.primaryPill }]}
            >
              <Text style={[styles.resetBtnText, { color: colors.primary }]}>
                Show all classes
              </Text>
            </Pressable>
          </View>
        ) : (
          filtered.map((cls) => {
            const booked = bookedClassIds.includes(cls.id);
            const waitlisted = waitlistedClassIds.includes(cls.id);
            const isFull = !booked && cls.spotsLeft <= 0;
            const isLavender = cls.cardTheme === 'lavender';
            return (
              <View
                key={cls.id}
                style={[
                  styles.classCard,
                  { backgroundColor: colors.card, borderColor: colors.borderSubtle },
                  !isDark && shadows.card,
                ]}
              >
                <View style={styles.classTop}>
                  <View
                    style={[
                      styles.catBadge,
                      {
                        backgroundColor: isLavender
                          ? colors.pastelLavender
                          : colors.pastelCream,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.catBadgeText,
                        {
                          color: isLavender
                            ? colors.pastelLavenderText
                            : colors.pastelCreamText,
                        },
                      ]}
                    >
                      {cls.chipLabel}
                    </Text>
                  </View>
                  <Text style={[styles.intensityText, { color: colors.inkMuted }]}>
                    {cls.intensity} · {cls.caloriesEst} kcal
                  </Text>
                </View>

                <Text style={[styles.classTitle, { color: colors.inkStrong }]}>
                  {cls.title}
                </Text>
                <Text style={[styles.classMeta, { color: colors.inkSecondary }]}>
                  {cls.dayKey} · {cls.timeLabel} · {cls.durationMin} min
                </Text>
                <View style={styles.classFooter}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={[styles.instructorText, { color: colors.inkPrimary }]}>
                      {cls.instructor}
                    </Text>
                    <View style={styles.locRow}>
                      <Ionicons
                        name="location-outline"
                        size={13}
                        color={colors.inkMuted}
                      />
                      <Text
                        numberOfLines={1}
                        style={[styles.centerText, { color: colors.inkMuted }]}
                      >
                        {cls.centerName} · {booked ? cls.spotsLeft - 1 : cls.spotsLeft} spots left
                      </Text>
                    </View>
                  </View>

                  <Pressable
                    onPress={() => handleToggle(cls.id)}
                    style={({ pressed }) => [
                      styles.bookBtn,
                      {
                        backgroundColor: booked
                          ? colors.greenSoft
                          : waitlisted
                            ? colors.pastelCream
                            : isFull
                              ? colors.surfaceMuted
                              : colors.primary,
                      },
                      pressed && { opacity: 0.85 },
                    ]}
                  >
                    <Ionicons
                      name={
                        booked
                          ? 'checkmark'
                          : waitlisted
                            ? 'time-outline'
                            : isFull
                              ? 'hourglass-outline'
                              : 'add'
                      }
                      size={16}
                      color={
                        booked
                          ? colors.greenDark
                          : waitlisted
                            ? colors.pastelCreamText
                            : isFull
                              ? colors.inkPrimary
                              : colors.white
                      }
                    />
                    <Text
                      style={[
                        styles.bookBtnText,
                        {
                          color: booked
                            ? colors.greenDark
                            : waitlisted
                              ? colors.pastelCreamText
                              : isFull
                                ? colors.inkPrimary
                                : colors.white,
                        },
                      ]}
                    >
                      {booked
                        ? 'Booked'
                        : waitlisted
                          ? 'Waitlisted'
                          : isFull
                            ? 'Join Waitlist'
                            : 'Book'}
                    </Text>
                  </Pressable>
                </View>
              </View>
            );
          })
        )}
      </View>

      <Pressable
        onPress={onOpenWorkoutTimer}
        style={[styles.timerBanner, { backgroundColor: colors.primarySoft }]}
      >
        <View style={[styles.timerIconWrap, { backgroundColor: colors.card }]}>
          <Ionicons name="barbell-outline" size={22} color={colors.primary} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.timerTitle, { color: colors.inkStrong }]}>
            Training solo today?
          </Text>
          <Text style={[styles.timerSub, { color: colors.inkMuted }]}>
            Log sets, reps, weights & launch the rest timer
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={20} color={colors.inkMuted} />
      </Pressable>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: 24, gap: 20 },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  headerActions: { flexDirection: 'row', gap: 10 },
  pageTitle: { fontFamily: fonts.bold, fontSize: 26, lineHeight: 32 },
  subtitle: { fontFamily: fonts.medium, fontSize: 13 },
  calendarStrip: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginHorizontal: -24,
    paddingHorizontal: 24,
    paddingVertical: 16,
  },
  dayItem: { alignItems: 'center', gap: 8 },
  dayLetter: { fontFamily: fonts.medium, fontSize: 12 },
  dateBadge: {
    minWidth: 32,
    height: 32,
    borderRadius: radii.dayPill,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  dateNum: { fontFamily: fonts.medium, fontSize: 13 },
  bleedScroll: { marginHorizontal: -24 },
  chipRow: { paddingHorizontal: 24, gap: 10 },
  catChip: { paddingHorizontal: 16, paddingVertical: 9, borderRadius: radii.pill },
  catChipText: { fontFamily: fonts.medium, fontSize: 13 },
  list: { gap: 14 },
  classCard: { borderRadius: radii.card, padding: 18, gap: 8, borderWidth: 1 },
  classTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  catBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: radii.pill },
  catBadgeText: {
    fontFamily: fonts.bold,
    fontSize: 10,
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  intensityText: { fontFamily: fonts.medium, fontSize: 12 },
  classTitle: { fontFamily: fonts.bold, fontSize: 18, lineHeight: 24 },
  classMeta: { fontFamily: fonts.medium, fontSize: 13 },
  classFooter: {
    marginTop: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  instructorText: { fontFamily: fonts.bold, fontSize: 13 },
  locRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  centerText: { fontFamily: fonts.medium, fontSize: 12, flexShrink: 1 },
  bookBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: radii.pill,
  },
  bookBtnText: { fontFamily: fonts.bold, fontSize: 13 },
  emptyCard: {
    alignItems: 'center',
    gap: 10,
    padding: 32,
    borderRadius: radii.card,
  },
  emptyTitle: { fontFamily: fonts.medium, fontSize: 14 },
  resetBtn: { paddingHorizontal: 16, paddingVertical: 9, borderRadius: radii.pill },
  resetBtnText: { fontFamily: fonts.bold, fontSize: 13 },
  timerBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 16,
    borderRadius: radii.card,
  },
  timerIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  timerTitle: { fontFamily: fonts.bold, fontSize: 15 },
  timerSub: { fontFamily: fonts.medium, fontSize: 12 },
});
