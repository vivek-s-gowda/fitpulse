import { AmenityType } from '../config/gymConfig';

export type TabKey = 'home' | 'classes' | 'meals' | 'stats' | 'profile';

export type ThemePreference = 'system' | 'light' | 'dark';

export type MealType = 'Breakfast' | 'Lunch' | 'Dinner' | 'Snack';

export interface MealAnalysis {
  dishName: string;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
  healthScore: number; // 1..10
  detectedItems: string[];
  insights: string[];
  source: 'gemini' | 'manual';
}

export interface MealEntry extends MealAnalysis {
  id: string;
  dateKey: string; // YYYY-MM-DD local date
  mealType: MealType;
  photoUri?: string;
  notes?: string;
  loggedAtIso: string;
}

export type ClassCategory =
  | 'All'
  | 'Strength'
  | 'HRX'
  | 'Yoga'
  | 'Boxing'
  | 'Dance'
  | 'HIIT';

export interface GymClass {
  id: string;
  title: string;
  category: Exclude<ClassCategory, 'All'>;
  chipLabel: string;
  dayKey: string;
  timeLabel: string;
  durationMin: number;
  instructor: string;
  centerId: string;
  centerName: string;
  intensity: 'Low' | 'Medium' | 'High';
  spotsLeft: number;
  caloriesEst: number;
  cardTheme: 'lavender' | 'cream';
  illustration: 'treadmill' | 'pushups';
}

export interface AttendanceRecord {
  id: string;
  centerId: string;
  centerName: string;
  markedAtIso: string;
  source: 'qr' | 'desk';
  rawPayload?: string;
}

export interface WorkoutLogEntry {
  id: string;
  exercise: string;
  sets: number;
  reps: number;
  weightKg: number;
  loggedAtIso: string;
}

export interface TenantAnnouncement {
  id: string;
  audience: string;
  title: string;
  body: string;
  createdAtIso: string;
}

export interface BodyMetricEntry {
  id: string;
  weightKg?: number;
  bodyFatPct?: number;
  waistCm?: number;
  chestCm?: number;
  armCm?: number;
  recordedAt: string; // YYYY-MM-DD
}

export interface PersonalRecordEntry {
  id: string;
  exerciseName: string;
  weightKg: number;
  reps: number;
  achievedAt: string; // YYYY-MM-DD
}

export interface ChatFacilityCard {
  centerId: string;
  title: string;
  distance: string;
  priceText: string;
  amenities: AmenityType[];
}

export interface ChatMessage {
  id: string;
  sender: 'bot' | 'user';
  text: string;
  timestamp: string;
  source?: 'gemini' | 'assistant';
  quickReplies?: string[];
  facilityCard?: ChatFacilityCard;
  actionType?: 'open_scanner' | 'open_classes' | 'open_stats' | 'open_meals';
  actionLabel?: string;
}

export function getDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}
