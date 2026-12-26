import React, { useEffect, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { QUICK_EXERCISES } from '../data/seedData';
import { useApp } from '../state/AppContext';
import { useTheme } from '../theme/ThemeContext';
import { fonts, radii, shadows } from '../theme/tokens';
import { IconButton } from './IconButton';

interface WorkoutTimerModalProps {
  visible: boolean;
  onClose: () => void;
}

const PRESET_SECONDS = [30, 60, 90, 120];

const EXERCISE_DEMO_MAP: Record<
  string,
  { gif: number; muscles: string; cue: string }
> = {
  'Barbell Squat': {
    gif: require('../../assets/exercises/barbell-squat.gif'),
    muscles: 'Quads · Glutes · Core',
    cue: 'Chest up, knees track over toes, drive through mid-foot.',
  },
  'Bench Press': {
    gif: require('../../assets/exercises/bench-press.gif'),
    muscles: 'Chest · Triceps · Front Delts',
    cue: 'Shoulder blades pinched, lower bar to mid-chest, press smoothly.',
  },
  Deadlift: {
    gif: require('../../assets/exercises/deadlift.gif'),
    muscles: 'Hamstrings · Glutes · Back',
    cue: 'Flat spine, bar close to shins, hinge hips through at lockout.',
  },
  'Push-ups': {
    gif: require('../../assets/exercises/push-ups.gif'),
    muscles: 'Chest · Shoulders · Core',
    cue: 'Rigid plank line, elbows ~45° from ribs, full range of motion.',
  },
  'Pull-ups': {
    gif: require('../../assets/exercises/pull-ups.gif'),
    muscles: 'Lats · Upper Back · Biceps',
    cue: 'Start from dead hang, pull elbows down toward ribs, chin over bar.',
  },
  'Overhead Press': {
    gif: require('../../assets/exercises/overhead-press.gif'),
    muscles: 'Shoulders · Triceps · Core',
    cue: 'Brace glutes & abs, press bar vertically overhead past chin.',
  },
  'Kettlebell Swing': {
    gif: require('../../assets/exercises/kettlebell-swing.gif'),
    muscles: 'Posterior Chain · Conditioning',
    cue: 'Explosive hip snap — arms act as ropes, not front-raising.',
  },
  'Plank Hold': {
    gif: require('../../assets/exercises/plank-hold.gif'),
    muscles: 'Deep Core · Stability',
    cue: 'Squeeze glutes & brace abs, keep hips level with shoulders.',
  },
};

export const WorkoutTimerModal: React.FC<WorkoutTimerModalProps> = ({
  visible,
  onClose,
}) => {
  const insets = useSafeAreaInsets();
  const { colors, isDark } = useTheme();
  const { workoutLogs, addWorkoutLog, sessionRemainingSec, endWorkoutSession } = useApp();

  const sessionMm = String(Math.floor(sessionRemainingSec / 60)).padStart(2, '0');
  const sessionSs = String(sessionRemainingSec % 60).padStart(2, '0');

  const [selectedExercise, setSelectedExercise] = useState(QUICK_EXERCISES[0]);
  const [sets, setSets] = useState('3');
  const [reps, setReps] = useState('12');
  const [weightKg, setWeightKg] = useState('40');
  const [secondsLeft, setSecondsLeft] = useState(60);
  const [isRunning, setIsRunning] = useState(false);

  useEffect(() => {
    if (!isRunning) return;
    if (secondsLeft <= 0) {
      setIsRunning(false);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      return;
    }
    const id = setTimeout(() => setSecondsLeft((s) => s - 1), 1000);
    return () => clearTimeout(id);
  }, [isRunning, secondsLeft]);

  const handleLogSet = () => {
    addWorkoutLog({
      exercise: selectedExercise,
      sets: Math.max(1, parseInt(sets, 10) || 3),
      reps: Math.max(1, parseInt(reps, 10) || 10),
      weightKg: Math.max(0, parseFloat(weightKg) || 0),
    });
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
  };

  const formattedTime = `${Math.floor(secondsLeft / 60)}:${String(
    secondsLeft % 60,
  ).padStart(2, '0')}`;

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
          <IconButton onPress={onClose} accessibilityLabel="Close workout logger">
            <Ionicons name="close" size={22} color={colors.inkPrimary} />
          </IconButton>
          <Text style={[styles.headerTitle, { color: colors.inkPrimary }]}>
            Workout & Rest Timer
          </Text>
          <View style={{ width: 44 }} />
        </View>

        <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
          {sessionRemainingSec > 0 && (
            <View
              style={[
                styles.card,
                {
                  backgroundColor: colors.greenSoft,
                  borderColor: colors.greenDark,
                  borderWidth: 1.5,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                },
              ]}
            >
              <View style={{ gap: 2 }}>
                <Text style={[styles.sectionLabel, { color: colors.greenDark }]}>
                  1-Hour Gym Session Active
                </Text>
                <Text
                  style={[
                    styles.timerDigits,
                    {
                      color: colors.inkStrong,
                      fontSize: 44,
                      lineHeight: 50,
                      fontVariant: ['tabular-nums'],
                    },
                  ]}
                >
                  {sessionMm}:{sessionSs}
                </Text>
              </View>
              <Pressable
                onPress={endWorkoutSession}
                style={[styles.presetChip, { backgroundColor: colors.card }]}
              >
                <Text style={[styles.presetText, { color: colors.inkPrimary }]}>
                  End Session
                </Text>
              </Pressable>
            </View>
          )}

          <View style={[styles.timerCard, { backgroundColor: colors.pastelLavender }]}>
            <Text style={[styles.sectionLabel, { color: colors.pastelLavenderText }]}>
              Rest Timer
            </Text>
            <Text style={[styles.timerDigits, { color: colors.inkStrong }]}>
              {formattedTime}
            </Text>
            <View style={styles.presetRow}>
              {PRESET_SECONDS.map((sec) => {
                const active = !isRunning && secondsLeft === sec;
                return (
                  <Pressable
                    key={sec}
                    onPress={() => {
                      setIsRunning(false);
                      setSecondsLeft(sec);
                    }}
                    style={[
                      styles.presetChip,
                      { backgroundColor: active ? colors.activePillBg : colors.card },
                    ]}
                  >
                    <Text
                      style={[
                        styles.presetText,
                        { color: active ? colors.activePillText : colors.inkPrimary },
                      ]}
                    >
                      {sec}s
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <View style={styles.timerActions}>
              <Pressable
                onPress={() => setIsRunning((r) => !r)}
                style={[styles.primaryBtn, { flex: 1, backgroundColor: colors.primary }]}
              >
                <Ionicons
                  name={isRunning ? 'pause' : 'play'}
                  size={18}
                  color={colors.white}
                />
                <Text style={styles.primaryBtnText}>
                  {isRunning ? 'Pause' : 'Start Rest'}
                </Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  setIsRunning(false);
                  setSecondsLeft(60);
                }}
                style={[styles.secondaryBtn, { backgroundColor: colors.card }]}
              >
                <Ionicons name="refresh" size={18} color={colors.inkPrimary} />
              </Pressable>
            </View>
          </View>

          <View
            style={[
              styles.card,
              { backgroundColor: colors.card, borderColor: colors.borderSubtle },
              !isDark && shadows.card,
            ]}
          >
            <Text style={[styles.sectionTitle, { color: colors.inkHeading }]}>
              Log Exercise
            </Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chipScroll}
            >
              {QUICK_EXERCISES.map((ex) => {
                const active = selectedExercise === ex;
                return (
                  <Pressable
                    key={ex}
                    onPress={() => setSelectedExercise(ex)}
                    style={[
                      styles.exChip,
                      { backgroundColor: active ? colors.primaryPill : colors.surfaceMuted },
                    ]}
                  >
                    <Text
                      style={[
                        styles.exChipText,
                        {
                          color: active ? colors.primary : colors.inkSecondary,
                          fontFamily: active ? fonts.bold : fonts.medium,
                        },
                      ]}
                    >
                      {ex}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            {EXERCISE_DEMO_MAP[selectedExercise] && (
              <View
                style={[
                  styles.demoCard,
                  { backgroundColor: colors.primarySoft, borderColor: colors.borderSubtle },
                ]}
              >
                <Image
                  source={EXERCISE_DEMO_MAP[selectedExercise].gif}
                  style={styles.demoGif}
                  contentFit="contain"
                />
                <View style={styles.demoMeta}>
                  <Text style={[styles.demoMuscles, { color: colors.primaryDark }]}>
                    {EXERCISE_DEMO_MAP[selectedExercise].muscles}
                  </Text>
                  <Text style={[styles.demoCue, { color: colors.inkSecondary }]}>
                    {EXERCISE_DEMO_MAP[selectedExercise].cue}
                  </Text>
                </View>
              </View>
            )}

            <View style={styles.inputRow}>
              {[
                { label: 'Sets', value: sets, onChange: setSets, kb: 'number-pad' as const },
                { label: 'Reps', value: reps, onChange: setReps, kb: 'number-pad' as const },
                { label: 'Weight (kg)', value: weightKg, onChange: setWeightKg, kb: 'decimal-pad' as const },
              ].map((f) => (
                <View key={f.label} style={styles.inputCol}>
                  <Text style={[styles.inputLabel, { color: colors.inkMuted }]}>
                    {f.label}
                  </Text>
                  <TextInput
                    style={[
                      styles.input,
                      { borderColor: colors.border, color: colors.inkPrimary },
                    ]}
                    value={f.value}
                    onChangeText={f.onChange}
                    keyboardType={f.kb}
                  />
                </View>
              ))}
            </View>

            <Pressable
              onPress={handleLogSet}
              style={[styles.darkBtn, { backgroundColor: colors.activePillBg }]}
            >
              <Ionicons name="add-circle-outline" size={18} color={colors.white} />
              <Text style={styles.primaryBtnText}>Save {selectedExercise}</Text>
            </Pressable>
          </View>

          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: colors.inkHeading }]}>
              Recent Sets
            </Text>
            <Text style={[styles.mutedSmall, { color: colors.inkMuted }]}>
              {workoutLogs.length} logged
            </Text>
          </View>
          <View style={styles.logList}>
            {workoutLogs.slice(0, 8).map((log) => (
              <View
                key={log.id}
                style={[styles.logRow, { backgroundColor: colors.surfaceSoft }]}
              >
                <View style={[styles.logIcon, { backgroundColor: colors.primaryPill }]}>
                  <Ionicons name="barbell-outline" size={18} color={colors.primary} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.logTitle, { color: colors.inkPrimary }]}>
                    {log.exercise}
                  </Text>
                  <Text style={[styles.logMeta, { color: colors.inkMuted }]}>
                    {log.sets} sets × {log.reps} reps
                    {log.weightKg > 0 ? ` · ${log.weightKg} kg` : ' · Bodyweight'}
                  </Text>
                </View>
                <Text style={[styles.logTime, { color: colors.inkSubtle }]}>
                  {new Date(log.loggedAtIso).toLocaleTimeString('en-US', {
                    hour: 'numeric',
                    minute: '2-digit',
                  })}
                </Text>
              </View>
            ))}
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
    paddingBottom: 12,
  },
  headerTitle: { fontFamily: fonts.bold, fontSize: 18 },
  scroll: { paddingHorizontal: 24, paddingBottom: 40, gap: 20 },
  timerCard: {
    borderRadius: radii.card,
    padding: 20,
    alignItems: 'center',
    gap: 12,
  },
  sectionLabel: {
    fontFamily: fonts.bold,
    fontSize: 12,
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  },
  timerDigits: { fontFamily: fonts.bold, fontSize: 48, lineHeight: 56 },
  presetRow: { flexDirection: 'row', gap: 8 },
  presetChip: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: radii.pill },
  presetText: { fontFamily: fonts.medium, fontSize: 13 },
  timerActions: { flexDirection: 'row', gap: 10, width: '100%', marginTop: 4 },
  primaryBtn: {
    height: 48,
    borderRadius: radii.pill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  darkBtn: {
    height: 48,
    borderRadius: radii.pill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  secondaryBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: { fontFamily: fonts.medium, fontSize: 15, color: '#FFFFFF' },
  card: {
    borderRadius: radii.card,
    padding: 20,
    gap: 14,
    borderWidth: 1,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: { fontFamily: fonts.bold, fontSize: 18 },
  mutedSmall: { fontFamily: fonts.medium, fontSize: 12 },
  chipScroll: { gap: 8 },
  exChip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: radii.pill },
  exChipText: { fontSize: 13 },
  demoCard: {
    borderRadius: radii.cardSm,
    borderWidth: 1,
    overflow: 'hidden',
  },
  demoGif: {
    width: '100%',
    height: 170,
    backgroundColor: '#F2F8FF',
  },
  demoMeta: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 2,
  },
  demoMuscles: { fontFamily: fonts.bold, fontSize: 12 },
  demoCue: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 17 },
  inputRow: { flexDirection: 'row', gap: 10 },
  inputCol: { flex: 1, gap: 6 },
  inputLabel: { fontFamily: fonts.medium, fontSize: 12 },
  input: {
    height: 44,
    borderRadius: 14,
    borderWidth: 1.5,
    paddingHorizontal: 12,
    fontFamily: fonts.bold,
    fontSize: 16,
    textAlign: 'center',
  },
  logList: { gap: 10 },
  logRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: radii.cardSm,
  },
  logIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logTitle: { fontFamily: fonts.bold, fontSize: 14 },
  logMeta: { fontFamily: fonts.medium, fontSize: 12 },
  logTime: { fontFamily: fonts.medium, fontSize: 12 },
});
