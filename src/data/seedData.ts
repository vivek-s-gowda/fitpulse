import { gymConfig } from '../config/gymConfig';
import {
  AttendanceRecord,
  ChatMessage,
  ClassCategory,
  GymClass,
} from '../types/models';

export const CLASS_CATEGORIES: ClassCategory[] = [
  'All',
  'Strength',
  'HRX',
  'Yoga',
  'Boxing',
  'Dance',
  'HIIT',
];

export interface WeekDay {
  key: string;
  short: string;
  label: string;
  dateNum: number;
}

export function getCurrentWeekDays(): {
  monthLabel: string;
  days: WeekDay[];
  todayKey: string;
} {
  const now = new Date();
  const monthLabel = now.toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });
  const jsDay = now.getDay();
  const mondayOffset = jsDay === 0 ? -6 : 1 - jsDay;
  const monday = new Date(now);
  monday.setDate(now.getDate() + mondayOffset);

  const shortLetters = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
  const labels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const days: WeekDay[] = labels.map((label, idx) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + idx);
    return {
      key: label,
      short: shortLetters[idx],
      label,
      dateNum: d.getDate(),
    };
  });
  const todayIdx = jsDay === 0 ? 6 : jsDay - 1;
  return { monthLabel, days, todayKey: labels[todayIdx] };
}

const mainCenter = gymConfig.centers[0] ?? {
  id: 'center-main',
  name: gymConfig.gymName,
};
const secondCenter = gymConfig.centers[1] ?? mainCenter;
const thirdCenter = gymConfig.centers[2] ?? mainCenter;

export const SEED_CLASSES: GymClass[] = [
  {
    id: 'cls-1',
    title: 'Workout',
    category: 'Strength',
    chipLabel: 'FITNESS',
    dayKey: 'Mon',
    timeLabel: 'Today at 2:45 PM',
    durationMin: 50,
    instructor: 'Coach Rohan',
    centerId: mainCenter.id,
    centerName: mainCenter.name,
    intensity: 'High',
    spotsLeft: 6,
    caloriesEst: 480,
    cardTheme: 'lavender',
    illustration: 'treadmill',
  },
  {
    id: 'cls-2',
    title: 'Push-ups',
    category: 'HRX',
    chipLabel: 'WARM-UP',
    dayKey: 'Tue',
    timeLabel: 'Tomorrow at 08:00 AM',
    durationMin: 45,
    instructor: 'Coach Maya',
    centerId: mainCenter.id,
    centerName: mainCenter.name,
    intensity: 'Medium',
    spotsLeft: 9,
    caloriesEst: 360,
    cardTheme: 'cream',
    illustration: 'pushups',
  },
  {
    id: 'cls-3',
    title: 'HRX Burn',
    category: 'HRX',
    chipLabel: 'HRX',
    dayKey: 'Wed',
    timeLabel: '07:00 AM',
    durationMin: 50,
    instructor: 'Coach Vikram',
    centerId: mainCenter.id,
    centerName: mainCenter.name,
    intensity: 'High',
    spotsLeft: 4,
    caloriesEst: 540,
    cardTheme: 'lavender',
    illustration: 'treadmill',
  },
  {
    id: 'cls-4',
    title: 'Power Yoga Flow',
    category: 'Yoga',
    chipLabel: 'YOGA',
    dayKey: 'Wed',
    timeLabel: '06:30 PM',
    durationMin: 60,
    instructor: 'Coach Ananya',
    centerId: secondCenter.id,
    centerName: secondCenter.name,
    intensity: 'Low',
    spotsLeft: 11,
    caloriesEst: 260,
    cardTheme: 'cream',
    illustration: 'pushups',
  },
  {
    id: 'cls-5',
    title: 'Boxing Bag & Core',
    category: 'Boxing',
    chipLabel: 'BOXING',
    dayKey: 'Thu',
    timeLabel: '07:30 PM',
    durationMin: 50,
    instructor: 'Coach Kabir',
    centerId: thirdCenter.id,
    centerName: thirdCenter.name,
    intensity: 'High',
    spotsLeft: 5,
    caloriesEst: 610,
    cardTheme: 'lavender',
    illustration: 'treadmill',
  },
  {
    id: 'cls-6',
    title: 'Dance Fitness Jam',
    category: 'Dance',
    chipLabel: 'DANCE',
    dayKey: 'Fri',
    timeLabel: '06:00 PM',
    durationMin: 50,
    instructor: 'Coach Sneha',
    centerId: secondCenter.id,
    centerName: secondCenter.name,
    intensity: 'Medium',
    spotsLeft: 14,
    caloriesEst: 430,
    cardTheme: 'cream',
    illustration: 'pushups',
  },
  {
    id: 'cls-7',
    title: 'Metabolic HIIT',
    category: 'HIIT',
    chipLabel: 'HIIT',
    dayKey: 'Sat',
    timeLabel: '09:00 AM',
    durationMin: 40,
    instructor: 'Coach Arjun',
    centerId: mainCenter.id,
    centerName: mainCenter.name,
    intensity: 'High',
    spotsLeft: 3,
    caloriesEst: 590,
    cardTheme: 'lavender',
    illustration: 'treadmill',
  },
  {
    id: 'cls-8',
    title: 'Strength & Lift',
    category: 'Strength',
    chipLabel: 'STRENGTH',
    dayKey: 'Sun',
    timeLabel: '10:30 AM',
    durationMin: 60,
    instructor: 'Coach Rohan',
    centerId: thirdCenter.id,
    centerName: thirdCenter.name,
    intensity: 'High',
    spotsLeft: 8,
    caloriesEst: 470,
    cardTheme: 'cream',
    illustration: 'pushups',
  },
];

export const WEEKLY_ACTIVITY_HOURS = [
  { day: 'Mon', hours: 2.4 },
  { day: 'Tue', hours: 3.1 },
  { day: 'Wed', hours: 3.23 },
  { day: 'Thu', hours: 2.1 },
  { day: 'Fri', hours: 4.5 },
  { day: 'Sat', hours: 1.9 },
  { day: 'Sun', hours: 4.2 },
];

export const WEEKLY_CALORIES = [
  { day: 'Mon', kcal: 560, tone: 'blueLight' as const },
  { day: 'Tue', kcal: 680, tone: 'blueLight' as const },
  { day: 'Wed', kcal: 540, tone: 'primary' as const },
  { day: 'Thu', kcal: 240, tone: 'green' as const },
  { day: 'Fri', kcal: 360, tone: 'green' as const },
  { day: 'Sat', kcal: 360, tone: 'green' as const },
  { day: 'Sun', kcal: 710, tone: 'blueLight' as const },
];

export const QUICK_EXERCISES = [
  'Barbell Squat',
  'Bench Press',
  'Deadlift',
  'Push-ups',
  'Pull-ups',
  'Overhead Press',
  'Kettlebell Swing',
  'Plank Hold',
];

export const INITIAL_ATTENDANCE: AttendanceRecord[] = [];

export function formatShortTime(date: Date = new Date()): string {
  return date.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function createInitialMessages(): ChatMessage[] {
  return [
    {
      id: 'msg-welcome-1',
      sender: 'bot',
      text: `Hello, I’m ${gymConfig.botName}! 👋 I’m your AI fitness & nutrition coach at ${gymConfig.gymName}. Ask me about workouts, meals, recovery insights, or class bookings.`,
      timestamp: formatShortTime(),
      source: 'assistant',
      quickReplies: [
        'How are my calories today?',
        'Analyze a meal photo',
        'Book me a visit in a gym',
        'Scan QR to mark attendance',
      ],
    },
  ];
}
