import { gymConfig } from '../config/gymConfig';
import { ChatMessage, MealAnalysis, MealType } from '../types/models';
import { getSupabaseClient, isSupabaseConfigured } from './supabaseClient';

const GEMINI_ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/models';

export function resolveGeminiApiKey(customKey?: string): string {
  const trimmed = (customKey ?? '').trim();
  if (trimmed.length > 0) return trimmed;
  return (process.env.EXPO_PUBLIC_GEMINI_API_KEY ?? '').trim();
}

export function isLiveAiConfigured(customKey?: string): boolean {
  return resolveGeminiApiKey(customKey).length > 10 || isSupabaseConfigured;
}

function extractJsonObject(raw: string): Record<string, unknown> | null {
  const cleaned = raw
    .replace(/```json/gi, '')
    .replace(/```/g, '')
    .trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) return null;
  try {
    return JSON.parse(cleaned.slice(start, end + 1)) as Record<string, unknown>;
  } catch {
    return null;
  }
}

async function extractEdgeFunctionError(error: unknown): Promise<string> {
  if (error && typeof error === 'object' && 'context' in error) {
    const ctx = (error as {
      context?: { clone?: () => Response; text?: () => Promise<string>; json?: () => Promise<{ error?: string }> };
    }).context;
    if (ctx) {
      try {
        const readable = typeof ctx.clone === 'function' ? ctx.clone() : ctx;
        if (typeof readable.text === 'function') {
          const raw = await readable.text();
          if (raw) {
            try {
              const parsed = JSON.parse(raw) as { error?: string; message?: string };
              if (parsed.error) return String(parsed.error);
              if (parsed.message) return String(parsed.message);
            } catch {
              return raw.slice(0, 220);
            }
          }
        }
      } catch {
        // Fallback below
      }
    }
  }
  if (error instanceof Error && error.message) return error.message;
  return 'AI service request failed.';
}

export async function analyzeMealPhotoWithAI(params: {
  base64Image?: string;
  mimeType?: string;
  mealType: MealType;
  notes?: string;
  apiKey?: string;
}): Promise<MealAnalysis> {
  if (!params.base64Image) {
    throw new Error('Capture or select a meal photo before running AI analysis.');
  }

  const model = gymConfig.ai?.model || 'gemini-2.5-flash';
  const key = resolveGeminiApiKey(params.apiKey);

  // Preferred production path: server-side Supabase Edge Function proxy (key stays off client)
  if (!key) {
    const sb = getSupabaseClient();
    if (sb) {
      const { data, error } = await sb.functions.invoke('ai-proxy', {
        body: {
          action: 'meal_analysis',
          base64Image: params.base64Image,
          mimeType: params.mimeType || 'image/jpeg',
          mealType: params.mealType,
          notes: params.notes,
          appName: gymConfig.appName,
          gymName: gymConfig.gymName,
          model,
        },
      });
      if (error) {
        const detailed = await extractEdgeFunctionError(error);
        throw new Error(detailed);
      }
      if (data?.error) {
        throw new Error(String(data.error));
      }
      return data as MealAnalysis;
    }
    throw new Error(
      'AI is not configured. Add GEMINI_API_KEY in Supabase Secrets or in Profile → AI Settings.',
    );
  }

  // Direct Gemini call (when user explicitly supplied a key locally)
  const url = `${GEMINI_ENDPOINT}/${model}:generateContent?key=${encodeURIComponent(key)}`;
  const prompt = [
    `You are a certified sports nutritionist inside ${gymConfig.appName} (${gymConfig.gymName}).`,
    `Analyze this ${params.mealType} photo${params.notes ? ` (user note: "${params.notes}")` : ''}.`,
    'Estimate realistic portion calories and macronutrients accurately.',
    'Respond ONLY with raw valid JSON matching this exact schema (no markdown):',
    '{"dishName":"string","calories":number,"proteinG":number,"carbsG":number,"fatG":number,"fiberG":number,"healthScore":number,"detectedItems":["item1","item2"],"insights":["short actionable nutrition insight 1","insight 2","insight 3"]}',
  ].join('\n');

  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [
        {
          parts: [
            { text: prompt },
            {
              inline_data: {
                mime_type: params.mimeType || 'image/jpeg',
                data: params.base64Image,
              },
            },
          ],
        },
      ],
      generationConfig: {
        temperature: 0.25,
        responseMimeType: 'application/json',
      },
    }),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new Error(`Vision API error (${response.status}): ${errText.slice(0, 120)}`);
  }

  const json = await response.json();
  const text: string = json?.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
  const parsed = extractJsonObject(text);
  if (!parsed) {
    throw new Error('Unable to parse nutrition analysis from AI response.');
  }

  return {
    dishName: String(parsed.dishName || `${params.mealType} Meal`),
    calories: Math.max(0, Math.round(Number(parsed.calories) || 0)),
    proteinG: Math.max(0, Math.round(Number(parsed.proteinG) || 0)),
    carbsG: Math.max(0, Math.round(Number(parsed.carbsG) || 0)),
    fatG: Math.max(0, Math.round(Number(parsed.fatG) || 0)),
    fiberG: Math.max(0, Math.round(Number(parsed.fiberG) || 0)),
    healthScore: Math.min(10, Math.max(1, Math.round(Number(parsed.healthScore) || 7))),
    detectedItems: Array.isArray(parsed.detectedItems)
      ? parsed.detectedItems.map((i) => String(i)).slice(0, 6)
      : [],
    insights: Array.isArray(parsed.insights)
      ? parsed.insights.map((i) => String(i)).slice(0, 4)
      : [],
    source: 'gemini',
  };
}

export interface ChatContextSummary {
  streakCount: number;
  bookedCount: number;
  todayIntakeKcal: number;
  dailyIntakeGoal: number;
  todayBurnKcal: number;
  dailyBurnGoal: number;
  todayProteinG: number;
  proteinGoal: number;
  recentMealNames: string[];
  trackerSummary?: string;
}

export async function askFitBotAI(params: {
  history: ChatMessage[];
  userText: string;
  context: ChatContextSummary;
  apiKey?: string;
}): Promise<{ text: string; source: 'gemini' }> {
  const model = gymConfig.ai?.model || 'gemini-2.5-flash';
  const systemInstruction = [
    `You are ${gymConfig.botName}, a certified AI personal trainer & sports nutrition coach inside ${gymConfig.appName} for ${gymConfig.gymName} (${gymConfig.primaryBranch}, ${gymConfig.city}).`,
    'Current member snapshot:',
    `- Attendance streak: ${params.context.streakCount} days`,
    `- Booked upcoming classes: ${params.context.bookedCount}`,
    `- Today's calorie intake: ${params.context.todayIntakeKcal} / ${params.context.dailyIntakeGoal} kcal`,
    `- Today's calories burned: ${params.context.todayBurnKcal} / ${params.context.dailyBurnGoal} kcal`,
    `- Today's protein: ${params.context.todayProteinG}g / ${params.context.proteinGoal}g`,
    `- Meals logged today: ${params.context.recentMealNames.join(', ') || 'None yet'}`,
    params.context.trackerSummary
      ? `- Wearable health data: ${params.context.trackerSummary}`
      : '- Wearable health data: Not connected yet',
    `Centers: ${gymConfig.centers.map((c) => `${c.name} (${c.distance}, ${c.hours})`).join('; ')}.`,
    'Keep responses concise (2–4 short sentences or crisp bullets), practical, and tailored to the member data.',
  ].join('\n');

  const key = resolveGeminiApiKey(params.apiKey);

  // Preferred production path: server-side Supabase Edge Function proxy
  if (!key) {
    const sb = getSupabaseClient();
    if (sb) {
      const { data, error } = await sb.functions.invoke('ai-proxy', {
        body: {
          action: 'chat',
          history: params.history.slice(-8).map((m) => ({
            sender: m.sender,
            text: m.text,
          })),
          userText: params.userText,
          systemInstruction,
          model,
        },
      });
      if (error) {
        const detailed = await extractEdgeFunctionError(error);
        throw new Error(detailed);
      }
      if (data?.error) {
        throw new Error(String(data.error));
      }
      return { text: String(data.text), source: 'gemini' };
    }
    throw new Error(
      'AI is not configured. Add GEMINI_API_KEY in Supabase Secrets or in Profile → AI Settings.',
    );
  }

  const url = `${GEMINI_ENDPOINT}/${model}:generateContent?key=${encodeURIComponent(key)}`;
  const recentTurns = params.history.slice(-8).map((m) => ({
    role: m.sender === 'user' ? 'user' : 'model',
    parts: [{ text: m.text }],
  }));
  recentTurns.push({ role: 'user', parts: [{ text: params.userText }] });

  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      system_instruction: { parts: [{ text: systemInstruction }] },
      contents: recentTurns,
      generationConfig: {
        temperature: 0.6,
        maxOutputTokens: 320,
      },
    }),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new Error(`AI service error (${response.status}): ${errText.slice(0, 120)}`);
  }

  const json = await response.json();
  const replyText: string = json?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() ?? '';
  if (!replyText) {
    throw new Error('AI returned an empty response.');
  }

  return { text: replyText, source: 'gemini' };
}
