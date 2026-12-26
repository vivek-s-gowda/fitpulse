import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { IconButton } from '../components/IconButton';
import { analyzeMealPhotoWithAI } from '../services/aiService';
import { useApp } from '../state/AppContext';
import { useTheme } from '../theme/ThemeContext';
import { fonts, radii, shadows } from '../theme/tokens';
import { getDateKey, MealAnalysis, MealType } from '../types/models';

const MEAL_TYPES: MealType[] = ['Breakfast', 'Lunch', 'Dinner', 'Snack'];

interface DayOption {
  dateKey: string;
  short: string;
  dateNum: number;
  isToday: boolean;
}

function buildRollingWeek(): DayOption[] {
  const days: DayOption[] = [];
  const today = new Date();
  const letters = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
  for (let offset = -5; offset <= 1; offset++) {
    const d = new Date(today);
    d.setDate(today.getDate() + offset);
    days.push({
      dateKey: getDateKey(d),
      short: letters[d.getDay()],
      dateNum: d.getDate(),
      isToday: offset === 0,
    });
  }
  return days;
}

export const MealsScreen: React.FC<{ onOpenBot: () => void }> = ({ onOpenBot }) => {
  const insets = useSafeAreaInsets();
  const { colors, isDark } = useTheme();
  const {
    meals,
    addMeal,
    deleteMeal,
    dailyIntakeGoal,
    dailyBurnGoal,
    updateGoals,
    todayBurnKcal,
    geminiApiKey,
    liveAiEnabled,
  } = useApp();

  const week = useMemo(() => buildRollingWeek(), []);
  const todayKey = useMemo(() => getDateKey(new Date()), []);
  const [selectedDateKey, setSelectedDateKey] = useState(todayKey);

  // Add Meal Modal state
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [mealType, setMealType] = useState<MealType>('Lunch');
  const [photoUri, setPhotoUri] = useState<string | undefined>(undefined);
  const [photoBase64, setPhotoBase64] = useState<string | undefined>(undefined);
  const [photoMime, setPhotoMime] = useState<string>('image/jpeg');
  const [notes, setNotes] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [analysis, setAnalysis] = useState<MealAnalysis | null>(null);

  // Goals Modal state
  const [goalsModalOpen, setGoalsModalOpen] = useState(false);
  const [intakeInput, setIntakeInput] = useState(String(dailyIntakeGoal));
  const [burnInput, setBurnInput] = useState(String(dailyBurnGoal));

  const dayMeals = useMemo(
    () => meals.filter((m) => m.dateKey === selectedDateKey),
    [meals, selectedDateKey],
  );

  const dayTotals = useMemo(() => {
    return dayMeals.reduce(
      (acc, m) => ({
        calories: acc.calories + m.calories,
        proteinG: acc.proteinG + m.proteinG,
        carbsG: acc.carbsG + m.carbsG,
        fatG: acc.fatG + m.fatG,
      }),
      { calories: 0, proteinG: 0, carbsG: 0, fatG: 0 },
    );
  }, [dayMeals]);

  const burnForSelectedDay =
    selectedDateKey === todayKey
      ? todayBurnKcal
      : dayMeals.length > 0
        ? Math.round(dailyBurnGoal * 0.78)
        : 0;

  const intakePct = Math.min(1, dayTotals.calories / Math.max(dailyIntakeGoal, 1));
  const burnPct = Math.min(1, burnForSelectedDay / Math.max(dailyBurnGoal, 1));
  const netCalories = dayTotals.calories - burnForSelectedDay;

  const resetComposer = () => {
    setPhotoUri(undefined);
    setPhotoBase64(undefined);
    setNotes('');
    setAnalysis(null);
    setAnalyzing(false);
  };

  const openAddMeal = () => {
    resetComposer();
    setAddModalOpen(true);
  };

  const pickPhoto = async (mode: 'camera' | 'library') => {
    try {
      if (mode === 'camera') {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) {
          Alert.alert(
            'Camera Permission Needed',
            'Allow camera access to take a meal photo for AI calorie analysis.',
          );
          return;
        }
      } else {
        const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!perm.granted) {
          Alert.alert(
            'Photos Permission Needed',
            'Allow photo library access to upload a meal photo.',
          );
          return;
        }
      }

      const result =
        mode === 'camera'
          ? await ImagePicker.launchCameraAsync({
              allowsEditing: true,
              aspect: [4, 3],
              quality: 0.65,
              base64: true,
            })
          : await ImagePicker.launchImageLibraryAsync({
              mediaTypes: ['images'],
              allowsEditing: true,
              aspect: [4, 3],
              quality: 0.65,
              base64: true,
            });

      if (result.canceled || !result.assets?.[0]) return;
      const asset = result.assets[0];
      setPhotoUri(asset.uri);
      setPhotoBase64(asset.base64 ?? undefined);
      setPhotoMime(asset.mimeType || 'image/jpeg');
      setAnalysis(null);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    } catch (err) {
      Alert.alert(
        'Could not pick photo',
        err instanceof Error ? err.message : 'Please try again.',
      );
    }
  };

  const handleAnalyze = async () => {
    setAnalyzing(true);
    try {
      const result = await analyzeMealPhotoWithAI({
        base64Image: photoBase64,
        mimeType: photoMime,
        mealType,
        notes,
        apiKey: geminiApiKey,
      });
      setAnalysis(result);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    } catch (err) {
      Alert.alert(
        'AI Analysis Failed',
        err instanceof Error ? err.message : 'Please check your API key or network.',
      );
    } finally {
      setAnalyzing(false);
    }
  };

  const handleSaveMeal = () => {
    if (!analysis) return;
    addMeal({
      ...analysis,
      dateKey: selectedDateKey,
      mealType,
      photoUri,
      notes: notes.trim() || undefined,
    });
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    setAddModalOpen(false);
    resetComposer();
  };

  const handleSaveGoals = () => {
    const intake = parseInt(intakeInput, 10) || dailyIntakeGoal;
    const burn = parseInt(burnInput, 10) || dailyBurnGoal;
    updateGoals(intake, burn);
    setGoalsModalOpen(false);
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
      {/* Header */}
      <View style={styles.headerRow}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.pageTitle, { color: colors.inkPrimary }]}>
            Meals & Calories
          </Text>
          <View style={styles.aiStatusRow}>
            <View
              style={[
                styles.aiDot,
                { backgroundColor: liveAiEnabled ? colors.greenActive : colors.amberStar },
              ]}
            />
            <Text style={[styles.subtitle, { color: colors.inkMuted }]}>
              {liveAiEnabled ? 'Gemini Vision AI Active' : 'Configure AI key in Profile → AI Settings'}
            </Text>
          </View>
        </View>
        <View style={styles.headerActions}>
          <IconButton
            onPress={() => {
              setIntakeInput(String(dailyIntakeGoal));
              setBurnInput(String(dailyBurnGoal));
              setGoalsModalOpen(true);
            }}
            accessibilityLabel="Edit calorie goals"
          >
            <Ionicons name="options-outline" size={20} color={colors.inkPrimary} />
          </IconButton>
          <IconButton onPress={openAddMeal} accessibilityLabel="Add meal photo">
            <Ionicons name="camera-outline" size={20} color={colors.primary} />
          </IconButton>
        </View>
      </View>

      {/* Day-by-Day Strip */}
      <View style={[styles.calendarStrip, { backgroundColor: colors.surfaceSoft }]}>
        {week.map((d) => {
          const active = d.dateKey === selectedDateKey;
          const hasMeals = meals.some((m) => m.dateKey === d.dateKey);
          return (
            <Pressable
              key={d.dateKey}
              onPress={() => setSelectedDateKey(d.dateKey)}
              style={styles.dayCol}
            >
              <Text style={[styles.dayLetter, { color: colors.primary }]}>
                {d.isToday ? '•' : d.short}
              </Text>
              <View
                style={[
                  styles.datePill,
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
              <View
                style={[
                  styles.mealDot,
                  {
                    backgroundColor: hasMeals ? colors.greenActive : 'transparent',
                  },
                ]}
              />
            </Pressable>
          );
        })}
      </View>

      {/* Daily Intake vs Targeted Burn Summary Card */}
      <View
        style={[
          styles.summaryCard,
          {
            backgroundColor: colors.card,
            borderColor: colors.borderSubtle,
          },
          !isDark && shadows.card,
        ]}
      >
        <View style={styles.summaryTopRow}>
          <View>
            <Text style={[styles.summaryLabel, { color: colors.inkMuted }]}>
              Net Calories
            </Text>
            <Text style={[styles.netValue, { color: colors.inkStrong }]}>
              {netCalories} kcal
            </Text>
          </View>
          <Pressable
            onPress={() => {
              setIntakeInput(String(dailyIntakeGoal));
              setBurnInput(String(dailyBurnGoal));
              setGoalsModalOpen(true);
            }}
            style={[styles.editGoalPill, { backgroundColor: colors.primaryPill }]}
          >
            <Ionicons name="flag-outline" size={13} color={colors.primary} />
            <Text style={[styles.editGoalText, { color: colors.primary }]}>
              Edit Targets
            </Text>
          </Pressable>
        </View>

        {/* Intake Bar */}
        <View style={styles.progressBlock}>
          <View style={styles.progressLabelRow}>
            <Text style={[styles.progressName, { color: colors.inkHeading }]}>
              Intake Calories
            </Text>
            <Text style={[styles.progressVal, { color: colors.inkPrimary }]}>
              {dayTotals.calories} / {dailyIntakeGoal} kcal
            </Text>
          </View>
          <View style={[styles.barTrack, { backgroundColor: colors.ringCaloriesTrack }]}>
            <View
              style={[
                styles.barFill,
                { width: `${Math.round(intakePct * 100)}%`, backgroundColor: colors.ringCalories },
              ]}
            />
          </View>
        </View>

        {/* Targeted Burn Bar */}
        <View style={styles.progressBlock}>
          <View style={styles.progressLabelRow}>
            <Text style={[styles.progressName, { color: colors.inkHeading }]}>
              Targeted Burn
            </Text>
            <Text style={[styles.progressVal, { color: colors.inkPrimary }]}>
              {burnForSelectedDay} / {dailyBurnGoal} kcal
            </Text>
          </View>
          <View style={[styles.barTrack, { backgroundColor: colors.primaryTrack }]}>
            <View
              style={[
                styles.barFill,
                { width: `${Math.round(burnPct * 100)}%`, backgroundColor: colors.primary },
              ]}
            />
          </View>
        </View>

        {/* Macro Pills */}
        <View style={styles.macroRow}>
          <View style={[styles.macroBox, { backgroundColor: colors.surfaceSoft }]}>
            <Text style={[styles.macroVal, { color: colors.primary }]}>
              {dayTotals.proteinG}g
            </Text>
            <Text style={[styles.macroLbl, { color: colors.inkMuted }]}>Protein</Text>
          </View>
          <View style={[styles.macroBox, { backgroundColor: colors.surfaceSoft }]}>
            <Text style={[styles.macroVal, { color: colors.pastelCreamText }]}>
              {dayTotals.carbsG}g
            </Text>
            <Text style={[styles.macroLbl, { color: colors.inkMuted }]}>Carbs</Text>
          </View>
          <View style={[styles.macroBox, { backgroundColor: colors.surfaceSoft }]}>
            <Text style={[styles.macroVal, { color: colors.ringCalories }]}>
              {dayTotals.fatG}g
            </Text>
            <Text style={[styles.macroLbl, { color: colors.inkMuted }]}>Fat</Text>
          </View>
        </View>
      </View>

      {/* Primary Add Meal Photo CTA */}
      <Pressable
        onPress={openAddMeal}
        style={({ pressed }) => [
          styles.photoCta,
          { backgroundColor: colors.primary },
          pressed && { opacity: 0.9 },
        ]}
      >
        <Ionicons name="sparkles" size={18} color={colors.white} />
        <Text style={styles.photoCtaText}>Snap or Upload Meal Photo (AI)</Text>
      </Pressable>

      {/* Day's Logged Meals */}
      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: colors.inkHeading }]}>
            Meals ({dayMeals.length})
          </Text>
          <Pressable onPress={onOpenBot}>
            <Text style={[styles.askCoachText, { color: colors.primary }]}>
              Ask AI Coach
            </Text>
          </Pressable>
        </View>

        {dayMeals.length === 0 ? (
          <View style={[styles.emptyCard, { backgroundColor: colors.surfaceSoft }]}>
            <Ionicons name="restaurant-outline" size={28} color={colors.inkSubtle} />
            <Text style={[styles.emptyTitle, { color: colors.inkMuted }]}>
              No meals logged for this day yet
            </Text>
            <Pressable
              onPress={openAddMeal}
              style={[styles.emptyBtn, { backgroundColor: colors.primaryPill }]}
            >
              <Text style={[styles.emptyBtnText, { color: colors.primary }]}>
                Add First Meal
              </Text>
            </Pressable>
          </View>
        ) : (
          <View style={styles.mealList}>
            {dayMeals.map((meal) => (
              <View
                key={meal.id}
                style={[
                  styles.mealCard,
                  { backgroundColor: colors.card, borderColor: colors.borderSubtle },
                  !isDark && shadows.card,
                ]}
              >
                <View style={styles.mealTop}>
                  {meal.photoUri ? (
                    <Image
                      source={{ uri: meal.photoUri }}
                      style={styles.mealThumb}
                      contentFit="cover"
                    />
                  ) : (
                    <View
                      style={[
                        styles.mealThumbFallback,
                        { backgroundColor: colors.pastelLavender },
                      ]}
                    >
                      <Ionicons
                        name="restaurant-outline"
                        size={22}
                        color={colors.pastelLavenderText}
                      />
                    </View>
                  )}
                  <View style={{ flex: 1, gap: 3 }}>
                    <View style={styles.mealBadgeRow}>
                      <View
                        style={[
                          styles.typePill,
                          { backgroundColor: colors.primaryPill },
                        ]}
                      >
                        <Text style={[styles.typePillText, { color: colors.primary }]}>
                          {meal.mealType}
                        </Text>
                      </View>
                      <Text style={[styles.scoreText, { color: colors.greenDark }]}>
                        {meal.healthScore}/10
                      </Text>
                    </View>
                    <Text style={[styles.mealTitle, { color: colors.inkStrong }]}>
                      {meal.dishName}
                    </Text>
                    <Text style={[styles.mealMacros, { color: colors.inkMuted }]}>
                      {meal.calories} kcal · P {meal.proteinG}g · C {meal.carbsG}g · F {meal.fatG}g
                    </Text>
                  </View>
                  <Pressable
                    onPress={() => deleteMeal(meal.id)}
                    hitSlop={10}
                    accessibilityLabel="Delete meal"
                  >
                    <Ionicons name="trash-outline" size={18} color={colors.inkSubtle} />
                  </Pressable>
                </View>

                {meal.insights.length > 0 && (
                  <View
                    style={[
                      styles.insightBox,
                      { backgroundColor: colors.surfaceSoft },
                    ]}
                  >
                    <View style={styles.insightHeader}>
                      <Ionicons name="sparkles-outline" size={13} color={colors.primary} />
                      <Text style={[styles.insightHeaderText, { color: colors.primary }]}>
                        Nutrition Insight
                      </Text>
                    </View>
                    <Text style={[styles.insightText, { color: colors.inkSecondary }]}>
                      {meal.insights[0]}
                    </Text>
                  </View>
                )}
              </View>
            ))}
          </View>
        )}
      </View>

      {/* Add Meal Photo & AI Analysis Modal */}
      <Modal
        visible={addModalOpen}
        animationType="slide"
        onRequestClose={() => setAddModalOpen(false)}
      >
        <View
          style={[
            styles.modalScreen,
            {
              backgroundColor: colors.bg,
              paddingTop: Math.max(insets.top, 16),
              paddingBottom: Math.max(insets.bottom, 16),
            },
          ]}
        >
          <View style={styles.modalHeader}>
            <IconButton onPress={() => setAddModalOpen(false)} accessibilityLabel="Close">
              <Ionicons name="close" size={22} color={colors.inkPrimary} />
            </IconButton>
            <Text style={[styles.modalTitle, { color: colors.inkPrimary }]}>
              Analyze Meal Photo
            </Text>
            <View style={{ width: 44 }} />
          </View>

          <ScrollView
            contentContainerStyle={styles.modalBody}
            showsVerticalScrollIndicator={false}
          >
            {/* Meal Type Selector */}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {MEAL_TYPES.map((t) => {
                const active = mealType === t;
                return (
                  <Pressable
                    key={t}
                    onPress={() => setMealType(t)}
                    style={[
                      styles.typeChip,
                      {
                        backgroundColor: active
                          ? colors.activePillBg
                          : colors.surfaceMuted,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.typeChipText,
                        { color: active ? colors.activePillText : colors.inkHeading },
                      ]}
                    >
                      {t}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            {/* Photo Preview / Picker */}
            {photoUri ? (
              <View style={styles.previewWrap}>
                <Image
                  source={{ uri: photoUri }}
                  style={styles.previewImg}
                  contentFit="cover"
                />
                <Pressable
                  onPress={() => {
                    setPhotoUri(undefined);
                    setPhotoBase64(undefined);
                    setAnalysis(null);
                  }}
                  style={styles.removePhotoBtn}
                >
                  <Ionicons name="close" size={16} color={colors.white} />
                </Pressable>
              </View>
            ) : (
              <View
                style={[
                  styles.pickerPlaceholder,
                  { backgroundColor: colors.surfaceSoft, borderColor: colors.border },
                ]}
              >
                <Ionicons name="fast-food-outline" size={38} color={colors.inkSubtle} />
                <Text style={[styles.pickerHint, { color: colors.inkMuted }]}>
                  Take a clear photo of your plate or pick from gallery
                </Text>
              </View>
            )}

            <View style={styles.pickerBtnRow}>
              <Pressable
                onPress={() => pickPhoto('camera')}
                style={[styles.pickerBtn, { backgroundColor: colors.primaryPill }]}
              >
                <Ionicons name="camera-outline" size={18} color={colors.primary} />
                <Text style={[styles.pickerBtnText, { color: colors.primary }]}>
                  Take Photo
                </Text>
              </Pressable>
              <Pressable
                onPress={() => pickPhoto('library')}
                style={[styles.pickerBtn, { backgroundColor: colors.surfaceMuted }]}
              >
                <Ionicons name="images-outline" size={18} color={colors.inkPrimary} />
                <Text style={[styles.pickerBtnText, { color: colors.inkPrimary }]}>
                  Gallery
                </Text>
              </Pressable>
            </View>

            <TextInput
              style={[
                styles.notesInput,
                {
                  borderColor: colors.border,
                  color: colors.inkPrimary,
                  backgroundColor: colors.card,
                },
              ]}
              placeholder="Optional note (e.g. 2 rotis, dal, chicken breast)"
              placeholderTextColor={colors.inkSubtle}
              value={notes}
              onChangeText={setNotes}
            />

            <Pressable
              onPress={handleAnalyze}
              disabled={analyzing}
              style={[styles.analyzeBtn, { backgroundColor: colors.activePillBg }]}
            >
              {analyzing ? (
                <ActivityIndicator color={colors.white} />
              ) : (
                <>
                  <Ionicons name="sparkles" size={18} color={colors.white} />
                  <Text style={styles.analyzeBtnText}>
                    Analyze Meal with AI
                  </Text>
                </>
              )}
            </Pressable>

            {/* AI Results Card */}
            {analysis && (
              <View
                style={[
                  styles.resultCard,
                  { backgroundColor: colors.primarySoft },
                ]}
              >
                <View style={styles.resultHeader}>
                  <Text style={[styles.resultTitle, { color: colors.inkStrong }]}>
                    {analysis.dishName}
                  </Text>
                  <View style={[styles.scoreBadge, { backgroundColor: colors.greenSoft }]}>
                    <Text style={[styles.scoreBadgeText, { color: colors.greenDark }]}>
                      Score {analysis.healthScore}/10
                    </Text>
                  </View>
                </View>

                <Text style={[styles.resultKcal, { color: colors.primary }]}>
                  {analysis.calories} kcal
                </Text>

                <View style={styles.macroRow}>
                  <View style={[styles.macroBox, { backgroundColor: colors.card }]}>
                    <Text style={[styles.macroVal, { color: colors.inkStrong }]}>
                      {analysis.proteinG}g
                    </Text>
                    <Text style={[styles.macroLbl, { color: colors.inkMuted }]}>Protein</Text>
                  </View>
                  <View style={[styles.macroBox, { backgroundColor: colors.card }]}>
                    <Text style={[styles.macroVal, { color: colors.inkStrong }]}>
                      {analysis.carbsG}g
                    </Text>
                    <Text style={[styles.macroLbl, { color: colors.inkMuted }]}>Carbs</Text>
                  </View>
                  <View style={[styles.macroBox, { backgroundColor: colors.card }]}>
                    <Text style={[styles.macroVal, { color: colors.inkStrong }]}>
                      {analysis.fatG}g
                    </Text>
                    <Text style={[styles.macroLbl, { color: colors.inkMuted }]}>Fat</Text>
                  </View>
                  <View style={[styles.macroBox, { backgroundColor: colors.card }]}>
                    <Text style={[styles.macroVal, { color: colors.inkStrong }]}>
                      {analysis.fiberG}g
                    </Text>
                    <Text style={[styles.macroLbl, { color: colors.inkMuted }]}>Fiber</Text>
                  </View>
                </View>

                {analysis.detectedItems.length > 0 && (
                  <View style={styles.itemWrap}>
                    {analysis.detectedItems.map((it) => (
                      <View
                        key={it}
                        style={[styles.detectedChip, { backgroundColor: colors.card }]}
                      >
                        <Text style={[styles.detectedText, { color: colors.inkHeading }]}>
                          {it}
                        </Text>
                      </View>
                    ))}
                  </View>
                )}

                <View style={{ gap: 6 }}>
                  <Text style={[styles.insightsTitle, { color: colors.inkStrong }]}>
                    AI Food Insights
                  </Text>
                  {analysis.insights.map((tip, idx) => (
                    <Text
                      key={idx}
                      style={[styles.tipText, { color: colors.inkSecondary }]}
                    >
                      • {tip}
                    </Text>
                  ))}
                </View>

                <Pressable
                  onPress={handleSaveMeal}
                  style={[styles.saveBtn, { backgroundColor: colors.primary }]}
                >
                  <Ionicons name="checkmark-circle-outline" size={18} color={colors.white} />
                  <Text style={styles.analyzeBtnText}>
                    Save to {selectedDateKey === todayKey ? 'Today' : selectedDateKey}
                  </Text>
                </Pressable>
              </View>
            )}
          </ScrollView>
        </View>
      </Modal>

      {/* Edit Goals Modal */}
      <Modal
        visible={goalsModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setGoalsModalOpen(false)}
      >
        <View style={[styles.goalsBackdrop, { backgroundColor: colors.overlayBg }]}>
          <View style={[styles.goalsCard, { backgroundColor: colors.card }]}>
            <Text style={[styles.goalsTitle, { color: colors.inkStrong }]}>
              Daily Calorie Targets
            </Text>
            <View style={{ gap: 6 }}>
              <Text style={[styles.goalLabel, { color: colors.inkMuted }]}>
                Daily Intake Target (kcal)
              </Text>
              <TextInput
                style={[
                  styles.goalInput,
                  { borderColor: colors.border, color: colors.inkPrimary },
                ]}
                value={intakeInput}
                onChangeText={setIntakeInput}
                keyboardType="number-pad"
              />
            </View>
            <View style={{ gap: 6 }}>
              <Text style={[styles.goalLabel, { color: colors.inkMuted }]}>
                Targeted Burn Goal (kcal)
              </Text>
              <TextInput
                style={[
                  styles.goalInput,
                  { borderColor: colors.border, color: colors.inkPrimary },
                ]}
                value={burnInput}
                onChangeText={setBurnInput}
                keyboardType="number-pad"
              />
            </View>
            <View style={styles.pickerBtnRow}>
              <Pressable
                onPress={() => setGoalsModalOpen(false)}
                style={[styles.pickerBtn, { backgroundColor: colors.surfaceMuted }]}
              >
                <Text style={[styles.pickerBtnText, { color: colors.inkPrimary }]}>
                  Cancel
                </Text>
              </Pressable>
              <Pressable
                onPress={handleSaveGoals}
                style={[styles.pickerBtn, { backgroundColor: colors.primary }]}
              >
                <Text style={[styles.pickerBtnText, { color: colors.white }]}>Save</Text>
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
  content: { paddingHorizontal: 24, gap: 20 },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  headerActions: { flexDirection: 'row', gap: 10 },
  pageTitle: { fontFamily: fonts.bold, fontSize: 25, lineHeight: 32 },
  aiStatusRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  aiDot: { width: 7, height: 7, borderRadius: 4 },
  subtitle: { fontFamily: fonts.medium, fontSize: 12 },
  calendarStrip: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginHorizontal: -24,
    paddingHorizontal: 28,
    paddingVertical: 14,
  },
  dayCol: { alignItems: 'center', gap: 6 },
  dayLetter: { fontFamily: fonts.bold, fontSize: 12 },
  datePill: {
    minWidth: 32,
    height: 30,
    borderRadius: radii.dayPill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dateNum: { fontFamily: fonts.medium, fontSize: 13 },
  mealDot: { width: 5, height: 5, borderRadius: 3 },
  summaryCard: {
    borderRadius: radii.card,
    padding: 20,
    gap: 16,
    borderWidth: 1,
  },
  summaryTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  summaryLabel: { fontFamily: fonts.medium, fontSize: 12 },
  netValue: { fontFamily: fonts.bold, fontSize: 24, lineHeight: 30 },
  editGoalPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radii.pill,
  },
  editGoalText: { fontFamily: fonts.bold, fontSize: 12 },
  progressBlock: { gap: 6 },
  progressLabelRow: { flexDirection: 'row', justifyContent: 'space-between' },
  progressName: { fontFamily: fonts.medium, fontSize: 13 },
  progressVal: { fontFamily: fonts.bold, fontSize: 13 },
  barTrack: { height: 10, borderRadius: 8, overflow: 'hidden' },
  barFill: { height: 10, borderRadius: 8 },
  macroRow: { flexDirection: 'row', gap: 8 },
  macroBox: {
    flex: 1,
    borderRadius: 14,
    paddingVertical: 10,
    alignItems: 'center',
  },
  macroVal: { fontFamily: fonts.bold, fontSize: 15 },
  macroLbl: { fontFamily: fonts.medium, fontSize: 11 },
  photoCta: {
    height: 50,
    borderRadius: radii.pill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  photoCtaText: { fontFamily: fonts.bold, fontSize: 15, color: '#FFFFFF' },
  section: { gap: 12 },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sectionTitle: { fontFamily: fonts.bold, fontSize: 18 },
  askCoachText: { fontFamily: fonts.bold, fontSize: 13 },
  emptyCard: {
    padding: 28,
    borderRadius: radii.card,
    alignItems: 'center',
    gap: 10,
  },
  emptyTitle: { fontFamily: fonts.medium, fontSize: 14 },
  emptyBtn: { paddingHorizontal: 16, paddingVertical: 9, borderRadius: radii.pill },
  emptyBtnText: { fontFamily: fonts.bold, fontSize: 13 },
  mealList: { gap: 12 },
  mealCard: {
    borderRadius: radii.card,
    padding: 16,
    gap: 12,
    borderWidth: 1,
  },
  mealTop: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  mealThumb: { width: 58, height: 58, borderRadius: 14 },
  mealThumbFallback: {
    width: 58,
    height: 58,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mealBadgeRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  typePill: { paddingHorizontal: 9, paddingVertical: 2, borderRadius: radii.pill },
  typePillText: { fontFamily: fonts.bold, fontSize: 10, textTransform: 'uppercase' },
  scoreText: { fontFamily: fonts.bold, fontSize: 11 },
  mealTitle: { fontFamily: fonts.bold, fontSize: 15 },
  mealMacros: { fontFamily: fonts.medium, fontSize: 12 },
  insightBox: { borderRadius: 14, padding: 12, gap: 4 },
  insightHeader: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  insightHeaderText: { fontFamily: fonts.bold, fontSize: 11 },
  insightText: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 18 },
  modalScreen: { flex: 1 },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 24,
    paddingBottom: 12,
  },
  modalTitle: { fontFamily: fonts.bold, fontSize: 18 },
  modalBody: { paddingHorizontal: 24, paddingBottom: 40, gap: 16 },
  typeChip: { paddingHorizontal: 16, paddingVertical: 9, borderRadius: radii.pill },
  typeChipText: { fontFamily: fonts.medium, fontSize: 13 },
  previewWrap: { position: 'relative', borderRadius: 22, overflow: 'hidden' },
  previewImg: { width: '100%', height: 210, borderRadius: 22 },
  removePhotoBtn: {
    position: 'absolute',
    top: 10,
    right: 10,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(0,0,0,0.6)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pickerPlaceholder: {
    height: 170,
    borderRadius: 22,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingHorizontal: 24,
  },
  pickerHint: { fontFamily: fonts.medium, fontSize: 13, textAlign: 'center' },
  pickerBtnRow: { flexDirection: 'row', gap: 10 },
  pickerBtn: {
    flex: 1,
    height: 46,
    borderRadius: radii.pill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  pickerBtnText: { fontFamily: fonts.bold, fontSize: 14 },
  notesInput: {
    height: 46,
    borderRadius: 14,
    borderWidth: 1.5,
    paddingHorizontal: 14,
    fontFamily: fonts.regular,
    fontSize: 14,
  },
  analyzeBtn: {
    height: 48,
    borderRadius: radii.pill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  analyzeBtnText: { fontFamily: fonts.bold, fontSize: 15, color: '#FFFFFF' },
  resultCard: { borderRadius: radii.card, padding: 18, gap: 12 },
  resultHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  resultTitle: { flex: 1, fontFamily: fonts.bold, fontSize: 17 },
  scoreBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: radii.pill },
  scoreBadgeText: { fontFamily: fonts.bold, fontSize: 11 },
  resultKcal: { fontFamily: fonts.bold, fontSize: 28 },
  itemWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  detectedChip: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: radii.pill },
  detectedText: { fontFamily: fonts.medium, fontSize: 12 },
  insightsTitle: { fontFamily: fonts.bold, fontSize: 13 },
  tipText: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 19 },
  saveBtn: {
    height: 46,
    borderRadius: radii.pill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 4,
  },
  goalsBackdrop: {
    flex: 1,
    justifyContent: 'center',
    padding: 24,
  },
  goalsCard: { borderRadius: radii.card, padding: 24, gap: 14 },
  goalsTitle: { fontFamily: fonts.bold, fontSize: 19 },
  goalLabel: { fontFamily: fonts.medium, fontSize: 13 },
  goalInput: {
    height: 46,
    borderRadius: 14,
    borderWidth: 1.5,
    paddingHorizontal: 14,
    fontFamily: fonts.bold,
    fontSize: 16,
  },
});
