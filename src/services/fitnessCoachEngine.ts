import { gymConfig } from '../config/gymConfig';
import { RemoteBranch } from './backendSync';
import { HealthSnapshot } from './healthService';
import {
  AttendanceRecord,
  ChatFacilityCard,
  GymClass,
} from '../types/models';

export interface CoachContext {
  memberName?: string;
  streakCount: number;
  attendance: AttendanceRecord[];
  classes: GymClass[];
  bookedClassIds: string[];
  branches: RemoteBranch[];
  todayIntakeKcal: number;
  dailyIntakeGoal: number;
  todayBurnKcal: number;
  dailyBurnGoal: number;
  todayProteinG: number;
  proteinGoal: number;
  recentMealNames: string[];
  healthSnapshot: HealthSnapshot | null;
}

export interface CoachReply {
  text: string;
  quickReplies?: string[];
  facilityCard?: ChatFacilityCard;
  actionType?: 'open_scanner' | 'open_classes' | 'open_stats' | 'open_meals';
  actionLabel?: string;
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function hasAny(text: string, words: string[]): boolean {
  return words.some((w) => {
    const pattern = w.endsWith('*')
      ? `\\b${escapeRegex(w.slice(0, -1))}`
      : `\\b${escapeRegex(w)}\\b`;
    return new RegExp(pattern, 'i').test(text);
  });
}

function extractBodyStats(text: string): { weightKg?: number; heightCm?: number } {
  const wMatch = text.match(/(\d{2,3}(?:\.\d+)?)\s*(?:kg|kilo|kilograms?)/i);
  const hCmMatch = text.match(/(\d{3}(?:\.\d+)?)\s*(?:cm|centimet)/i);
  return {
    weightKg: wMatch ? Number(wMatch[1]) : undefined,
    heightCm: hCmMatch ? Number(hCmMatch[1]) : undefined,
  };
}

export function generateFitnessCoachReply(
  rawInput: string,
  ctx: CoachContext,
): CoachReply {
  const text = rawInput.trim().toLowerCase();
  const firstName =
    ctx.memberName && ctx.memberName !== 'Member' && ctx.memberName !== 'Guest'
      ? ` ${ctx.memberName.split(' ')[0]}`
      : '';

  const kcalLeft = ctx.dailyIntakeGoal - ctx.todayIntakeKcal;
  const proteinLeft = Math.max(0, ctx.proteinGoal - ctx.todayProteinG);
  const burnLeft = Math.max(0, ctx.dailyBurnGoal - ctx.todayBurnKcal);

  // 1. BMI / Weight / Height calculator
  const { weightKg, heightCm } = extractBodyStats(rawInput);
  if (weightKg && heightCm && heightCm > 100 && heightCm < 240) {
    const hM = heightCm / 100;
    const bmi = Number((weightKg / (hM * hM)).toFixed(1));
    const category =
      bmi < 18.5
        ? 'Underweight'
        : bmi < 25
          ? 'Healthy range'
          : bmi < 30
            ? 'Overweight'
            : 'Obese range';
    const maint = Math.round(weightKg * 30);
    const proteinTarget = Math.round(weightKg * 1.6);
    return {
      text: `Your quick metrics (${weightKg} kg, ${heightCm} cm):\n• BMI: ${bmi} (${category})\n• Est. maintenance: ~${maint} kcal/day\n• Fat loss target: ~${maint - 400} kcal/day\n• Daily protein target: ~${proteinTarget}g/day`,
      quickReplies: ['Fat loss plan', 'Muscle gain plan', 'High protein meals'],
    };
  }

  // 2. Greetings
  if (
    /^(hi|hello|hey|yo|hii+|sup|good morning|good afternoon|good evening|namaste)\b/.test(
      text,
    ) ||
    hasAny(text, ['what can you do', 'help me', 'how to use'])
  ) {
    return {
      text: `Hey${firstName}! I’m ${gymConfig.botName}, your built-in fitness coach at ${gymConfig.gymName}.\nI can help with:\n• Today’s calories, protein & meal ideas\n• Push/Pull/Legs, HIIT, abs & beginner workouts\n• Fat loss, muscle gain & BMI checks\n• Live classes, trainers & QR attendance`,
      quickReplies: [
        'How are my calories today?',
        'Give me a workout plan',
        'High protein meal ideas',
        'Show today’s classes',
      ],
    };
  }

  // 3. Branch / Facility card
  if (
    hasAny(text, [
      'facilities',
      'other center',
      'another center',
      'branch',
      'location',
      'address',
      'timing',
      'open hours',
      'gym near',
    ])
  ) {
    const showAlt = text.includes('another') || text.includes('second') || text.includes('lotus');
    const chosenBranch = showAlt
      ? ctx.branches[1] ?? ctx.branches[0]
      : ctx.branches[0];
    const fallbackCenter = showAlt
      ? gymConfig.centers[1] ?? gymConfig.centers[0]
      : gymConfig.centers[0];
    const title = chosenBranch
      ? `${chosenBranch.name} on ${chosenBranch.address}`
      : `${fallbackCenter.name} on ${fallbackCenter.address}`;
    const amenities = (chosenBranch?.amenities ?? fallbackCenter.amenities) as ('Gym' | 'SPA' | 'Pool')[];

    return {
      text: showAlt
        ? `Here is another ${gymConfig.gymName} branch nearby:`
        : `Here is our closest ${gymConfig.gymName} center:`,
      facilityCard: {
        centerId: chosenBranch?.code ?? fallbackCenter.id,
        title,
        distance: chosenBranch?.distance_label ?? fallbackCenter.distance,
        priceText: chosenBranch?.day_pass_price ?? fallbackCenter.dayPassPrice,
        amenities,
      },
      quickReplies: ['Show me another center', 'Show today’s classes', 'Scan QR to mark attendance'],
    };
  }

  // 4. Attendance / Streak / QR Check-In
  if (hasAny(text, ['attendance', 'check in', 'check-in', 'checkin', 'streak', 'scan', 'qr'])) {
    const latest = ctx.attendance[0];
    const lastLine = latest
      ? `Last check-in: ${latest.centerName} at ${new Date(
          latest.markedAtIso,
        ).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}.`
      : 'No check-ins logged yet today.';
    return {
      text: `You’re on a ${ctx.streakCount}-day streak (${ctx.attendance.length} total visits).\n${lastLine}\nTap below to scan the reception QR code.`,
      actionType: 'open_scanner',
      actionLabel: 'Open QR Scanner',
      quickReplies: ['How are my calories today?', 'Give me a workout plan'],
    };
  }

  // 5. Live Classes & Trainers
  if (hasAny(text, ['class*', 'trainer*', 'coach*', 'book*', 'schedule*', 'session*', 'yoga', 'boxing', 'hrx', 'zumba', 'dance'])) {
    const activeClasses = ctx.classes.slice(0, 4);
    const lines = activeClasses.map(
      (c) => `• ${c.title} (${c.instructor}) — ${c.timeLabel} · ${c.spotsLeft} spots`,
    );
    return {
      text:
        activeClasses.length > 0
          ? `Upcoming classes at ${gymConfig.gymName} (${ctx.bookedClassIds.length} booked):\n${lines.join('\n')}`
          : `You have ${ctx.bookedClassIds.length} booked session(s). Open Classes to view the latest schedule.`,
      actionType: 'open_classes',
      actionLabel: 'Open Classes & Book',
      quickReplies: ['Give me a workout plan', 'How are my calories today?'],
    };
  }

  // 6. Calories / Macros / Progress today
  if (hasAny(text, ['calorie*', 'kcal', 'intake', 'burn*', 'macro*', 'my progress', 'today'])) {
    const status =
      kcalLeft >= 0
        ? `${kcalLeft} kcal remaining in your budget.`
        : `${Math.abs(kcalLeft)} kcal over target — a 25–30 min brisk walk helps balance it.`;
    const mealsLine =
      ctx.recentMealNames.length > 0
        ? `Logged: ${ctx.recentMealNames.join(', ')}.`
        : 'No meals logged yet today.';
    return {
      text: `Today’s snapshot:\n• Intake: ${ctx.todayIntakeKcal} / ${ctx.dailyIntakeGoal} kcal\n• Protein: ${ctx.todayProteinG}g / ${ctx.proteinGoal}g (${proteinLeft}g left)\n• Burn: ${ctx.todayBurnKcal} / ${ctx.dailyBurnGoal} kcal (${burnLeft} kcal left)\n${status}\n${mealsLine}`,
      actionType: 'open_meals',
      actionLabel: 'Open Meals Tracker',
      quickReplies: ['High protein meal ideas', 'Pre-workout snack', 'Post-workout meal'],
    };
  }

  // 7. Supplements & Hydration (checked before generic protein/food keywords)
  if (hasAny(text, ['creatine', 'whey', 'supplement*', 'bcaa', 'caffeine'])) {
    return {
      text: 'Evidence-based essentials only:\n• Whey protein: convenient way to hit daily protein — optional if whole food covers it\n• Creatine monohydrate: 3–5g daily, anytime, with water (safe & proven for strength)\n• Caffeine: 150–200mg ~30 min pre-workout (avoid late evening)\nSkip expensive "fat burners" — calorie balance + sleep win every time.',
      quickReplies: ['High protein meal ideas', 'Muscle gain plan'],
    };
  }

  if (hasAny(text, ['water', 'hydrat*', 'electrolyte*'])) {
    return {
      text: 'Daily hydration guide:\n• Baseline: ~30–35 ml per kg bodyweight (~2.5–3.5 L/day)\n• Add 500–750 ml per hour of intense gym sweating\n• Pale-yellow urine = well hydrated; add a pinch of salt/electrolytes on heavy HIIT days.',
      quickReplies: ['Pre-workout snack', 'Post-workout meal'],
    };
  }

  // 8. Meal & Nutrition advice
  if (hasAny(text, ['pre workout', 'pre-workout', 'before gym', 'before workout'])) {
    return {
      text: 'Best pre-workout fuel (30–60 min before training):\n• 1 banana + 1 tbsp peanut butter\n• 1 slice whole-wheat toast + black coffee\n• Handful of dates + 300 ml water\nKeep fats/fiber low right before intense HIIT or heavy legs.',
      quickReplies: ['Post-workout meal', 'How much water?', 'Give me a workout plan'],
    };
  }

  if (hasAny(text, ['post workout', 'post-workout', 'after gym', 'after workout'])) {
    return {
      text: `Best post-workout recovery meal (within 2 hrs):\n• 25–35g lean protein (eggs, chicken, paneer, tofu, or whey)\n• Complex carbs (rice, roti, oats, sweet potato)\n• You still need ~${proteinLeft}g protein today!`,
      actionType: 'open_meals',
      actionLabel: 'Log Meal',
      quickReplies: ['High protein meal ideas', 'Creatine advice'],
    };
  }

  if (hasAny(text, ['breakfast'])) {
    return {
      text: 'Quick high-protein breakfasts (~350–450 kcal):\n• 3 boiled eggs / omelette + 2 whole-wheat toasts\n• Masala oats + Greek yogurt + chia seeds\n• Paneer bhurji + 1 multigrain roti\n• Besan chilla with mint chutney & curd',
      quickReplies: ['Lunch ideas', 'Dinner ideas', 'How are my calories today?'],
    };
  }

  if (hasAny(text, ['lunch'])) {
    return {
      text: 'Balanced gym lunches (~500–600 kcal):\n• Grilled chicken breast + rice + sautéed veggies\n• Rajma/chole + 2 rotis + cucumber salad + curd\n• Paneer tikka bowl with quinoa or brown rice\n• Egg curry + 2 phulkas + stir-fried beans',
      quickReplies: ['Dinner ideas', 'High protein meal ideas'],
    };
  }

  if (hasAny(text, ['dinner'])) {
    return {
      text: 'Light recovery dinners (~400–500 kcal):\n• Grilled fish/chicken/tofu + roasted vegetables\n• Dal tadka + 1–2 rotis + thick curd\n• Stir-fried paneer & broccoli bowl\nFinish dinner 2–3 hrs before sleep for better recovery.',
      quickReplies: ['High protein meal ideas', 'Sleep & recovery tips'],
    };
  }

  if (hasAny(text, ['protein*', 'meal*', 'diet*', 'food*', 'eat', 'eating', 'snack*', 'vegetarian', 'veg'])) {
    return {
      text: `Easy high-protein options (${proteinLeft}g left today):\n• Veg: Paneer (100g ≈ 18g), Soya chunks (50g ≈ 26g), Greek yogurt (≈ 10g), Dal + sprouts\n• Non-veg: Chicken breast (100g ≈ 31g), 3 whole eggs (≈ 18g), Fish (≈ 22g)\n• Quick snack: Roasted chana, whey shake, or boiled eggs`,
      actionType: 'open_meals',
      actionLabel: 'Log Meal Photo',
      quickReplies: ['Breakfast ideas', 'Lunch ideas', 'Dinner ideas'],
    };
  }

  // 8. Goals: Fat loss & Muscle gain
  if (hasAny(text, ['fat loss', 'weight loss', 'lose weight', 'cut', 'belly', 'slim'])) {
    return {
      text: 'Sustainable fat-loss blueprint:\n• Calorie deficit: 300–500 kcal/day below maintenance\n• Protein: 1.6–2.0 g per kg bodyweight (protects muscle)\n• Training: 3–4× strength/week + 8,000–10,000 daily steps\n• Sleep: 7–8 hrs to keep hunger hormones steady\nSend me e.g. "75kg 175cm" for your exact target!',
      quickReplies: ['High protein meal ideas', 'HIIT workout', '75kg 175cm'],
    };
  }

  if (hasAny(text, ['muscle', 'bulk', 'gain weight', 'hypertrophy', 'size'])) {
    return {
      text: 'Lean muscle-gain blueprint:\n• Slight surplus: +200–300 kcal/day above maintenance\n• Protein: 1.6–2.2 g/kg spread across 3–4 meals\n• Progressive overload: add 1 rep or 2.5 kg weekly on compound lifts\n• Sleep 7–8 hrs — muscle grows during recovery, not just lifting!',
      quickReplies: ['Push day workout', 'Pull day workout', 'Leg day workout'],
    };
  }

  // 9. Specific Workouts
  if (hasAny(text, ['push', 'chest', 'shoulder*', 'tricep*'])) {
    return {
      text: 'Push Day (Chest, Shoulders, Triceps · ~50 min):\n• Barbell / DB Bench Press: 4×8–10\n• Incline Dumbbell Press: 3×10–12\n• Overhead Shoulder Press: 3×8–10\n• Lateral Raises: 3×15\n• Tricep Rope Pushdowns: 3×12–15\nRest 60–90s between sets.',
      quickReplies: ['Pull day workout', 'Leg day workout', 'Warm-up routine'],
    };
  }

  if (hasAny(text, ['pull', 'back', 'bicep*'])) {
    return {
      text: 'Pull Day (Back & Biceps · ~50 min):\n• Lat Pulldown / Pull-ups: 4×8–10\n• Seated Cable / Barbell Row: 4×10\n• Single-Arm DB Row: 3×10 each\n• Face Pulls: 3×15\n• Dumbbell Bicep Curls: 3×12\nRest 60–90s between sets.',
      quickReplies: ['Leg day workout', 'Push day workout', 'Core workout'],
    };
  }

  if (hasAny(text, ['leg*', 'squat*', 'glute*', 'hamstring*', 'quad*'])) {
    return {
      text: 'Leg Day (~55 min):\n• Back / Goblet Squats: 4×8–10\n• Romanian Deadlifts: 4×10\n• Walking Lunges: 3×12 each leg\n• Leg Curls: 3×12–15\n• Standing Calf Raises: 4×15\nRest 90s on compounds, 60s on accessories.',
      quickReplies: ['Warm-up routine', 'Recovery tips', 'Post-workout meal'],
    };
  }

  if (hasAny(text, ['abs', 'core', 'six pack', 'plank'])) {
    return {
      text: '12-Min Core Finisher (3 rounds):\n• Plank Hold: 45s\n• Hanging Knee Raises / Dead Bugs: 12 reps\n• Russian Twists: 20 reps\n• Side Plank: 30s each side\nRest 45s between rounds. Remember: visible abs come mostly from nutrition & consistency!',
      quickReplies: ['Fat loss plan', 'HIIT workout'],
    };
  }

  if (hasAny(text, ['hiit', 'cardio', 'stamina', 'running', 'fat burn'])) {
    return {
      text: '20-Min Express HIIT (40s work / 20s rest × 4 rounds):\n• Jumping Jacks\n• Bodyweight Squats\n• Mountain Climbers\n• Push-ups\n• High Knees\nGreat for burning ~220–280 kcal fast!',
      quickReplies: ['Warm-up routine', 'Show today’s classes', 'How much water?'],
    };
  }

  if (hasAny(text, ['warm up', 'warm-up', 'warmup', 'stretch', 'mobility'])) {
    return {
      text: '5-Min Dynamic Warm-Up:\n• 60s brisk walk or jumping jacks\n• 10 arm circles each direction\n• 10 leg swings each leg\n• 10 hip hinges + bodyweight squats\n• 8 cat-cow + world’s greatest stretch\nSave static stretching (30s holds) for AFTER your workout.',
      quickReplies: ['Give me a workout plan', 'Push day workout', 'Leg day workout'],
    };
  }

  if (hasAny(text, ['workout*', 'plan*', 'routine*', 'split*', 'beginner*', 'home'])) {
    return {
      text: 'Balanced 4-Day Weekly Split:\n• Mon: Upper Strength (Push)\n• Tue: Lower Body (Legs)\n• Wed: Active Recovery / Yoga / Walk\n• Thu: Upper Pull (Back & Biceps)\n• Fri: Full Body HIIT / Boxing\n• Sat: Core + Cardio\n• Sun: Rest & stretch\nAsk me for any day (e.g. "Push day workout" or "Leg day workout")!',
      quickReplies: ['Push day workout', 'Pull day workout', 'Leg day workout', 'Core workout'],
    };
  }

  // 11. Wearables / Sleep / Recovery
  if (hasAny(text, ['sleep', 'recovery', 'sore', 'tired', 'rest day', 'pain', 'heart rate', 'steps'])) {
    const snap = ctx.healthSnapshot;
    const snapText = snap
      ? `\nYour synced tracker: ${snap.steps.toLocaleString()} steps, ${(snap.sleepMinutes / 60).toFixed(1)}h sleep, resting HR ${snap.restingHeartRate || '—'} bpm, recovery ${snap.recoveryScore}/100.`
      : '';
    return {
      text: `Recovery checklist:${snapText}\n• Aim for 7–8 hrs sleep consistently\n• Light walk + mobility if muscles are very sore\n• Sharp joint pain = stop immediately and consult a physio/doctor\n• Eat enough protein + stay hydrated`,
      actionType: 'open_stats',
      actionLabel: 'View Statistics',
      quickReplies: ['How much water?', 'Warm-up routine'],
    };
  }

  // Helpful fallback with tailored prompt suggestions
  return {
    text: `I didn’t catch that one fully — I specialize in fitness, workouts, nutrition, calories, recovery, classes, and QR check-ins at ${gymConfig.gymName}. Try asking one of these:`,
    quickReplies: [
      'How are my calories today?',
      'Give me a workout plan',
      'High protein meal ideas',
      'Show today’s classes',
      '75kg 175cm',
    ],
  };
}
