import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const GEMINI_ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/models";
const DEFAULT_MODELS = [
  "gemini-flash-latest",
  "gemini-2.5-flash-lite",
  "gemini-flash-lite-latest",
];
const EXCLUDED_SUBSTRINGS = ["tts", "image", "audio", "embedding", "live", "transcribe"];
const PER_CALL_TIMEOUT_MS = 15_000;

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

interface MealPayload {
  action: "meal_analysis";
  base64Image: string;
  mimeType?: string;
  mealType: string;
  notes?: string;
  appName?: string;
  gymName?: string;
  model?: string;
}

interface ChatPayload {
  action: "chat";
  history?: Array<{ sender: "user" | "bot"; text: string }>;
  userText: string;
  systemInstruction?: string;
  model?: string;
}

interface HealthPayload {
  action: "health";
}

type ProxyRequest = MealPayload | ChatPayload | HealthPayload;

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json",
    },
  });
}

function extractJsonObject(raw: string): Record<string, unknown> | null {
  const cleaned = raw.replace(/```json/gi, "").replace(/```/g, "").trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) return null;
  try {
    return JSON.parse(cleaned.slice(start, end + 1)) as Record<string, unknown>;
  } catch {
    return null;
  }
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = PER_CALL_TIMEOUT_MS,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function isUsableTextVisionModel(name: string): boolean {
  const lower = name.toLowerCase();
  if (!lower.includes("gemini")) return false;
  return !EXCLUDED_SUBSTRINGS.some((bad) => lower.includes(bad));
}

async function listAvailableFlashModels(apiKey: string): Promise<string[]> {
  try {
    const res = await fetchWithTimeout(
      `${GEMINI_ENDPOINT}?key=${encodeURIComponent(apiKey)}`,
      { method: "GET" },
      8_000,
    );
    if (!res.ok) return [];
    const data = (await res.json()) as {
      models?: Array<{ name?: string; supportedGenerationMethods?: string[] }>;
    };
    return (data.models ?? [])
      .filter((m) => (m.supportedGenerationMethods ?? []).includes("generateContent"))
      .map((m) => String(m.name ?? "").replace(/^models\//, ""))
      .filter(isUsableTextVisionModel)
      .filter((name) => name.includes("flash"))
      .slice(0, 6);
  } catch {
    return [];
  }
}

async function callGeminiWithFallback(
  apiKey: string,
  requestedModel: string | undefined,
  requestBody: Record<string, unknown>,
): Promise<
  | { ok: true; data: Record<string, unknown>; model: string }
  | { ok: false; status: number; message: string; triedModels: string[] }
> {
  const cleanReq = requestedModel?.replace(/[^a-z0-9.-]/gi, "");
  const safeReq = cleanReq && isUsableTextVisionModel(cleanReq) ? cleanReq : undefined;
  const triedModels: string[] = [];
  const candidates = Array.from(new Set([...DEFAULT_MODELS, ...(safeReq ? [safeReq] : [])]));

  let lastStatus = 500;
  let lastMessage = "Gemini request failed.";
  let saw404 = false;

  const tryModel = async (model: string) => {
    triedModels.push(model);
    const t0 = Date.now();
    try {
      const url = `${GEMINI_ENDPOINT}/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const upstream = await fetchWithTimeout(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(requestBody),
      });
      console.log(JSON.stringify({ event: "gemini_attempt", model, status: upstream.status, ms: Date.now() - t0 }));

      if (upstream.ok) {
        const data = (await upstream.json()) as Record<string, unknown>;
        return { ok: true as const, data, model };
      }

      lastStatus = upstream.status;
      const errText = await upstream.text().catch(() => "");
      try {
        const parsedErr = JSON.parse(errText) as { error?: { message?: string } };
        lastMessage = parsedErr?.error?.message || errText.slice(0, 220);
      } catch {
        lastMessage = errText.slice(0, 220) || `HTTP ${upstream.status}`;
      }

      if (upstream.status === 404) {
        saw404 = true;
        return null;
      }
      return { ok: false as const, status: lastStatus, message: lastMessage, triedModels };
    } catch (err) {
      const isAbort = err instanceof Error && err.name === "AbortError";
      lastStatus = isAbort ? 504 : 502;
      lastMessage = isAbort
        ? `Gemini model ${model} timed out after ${PER_CALL_TIMEOUT_MS / 1000}s.`
        : err instanceof Error
          ? err.message
          : "Network error calling Gemini.";
      console.log(JSON.stringify({ event: "gemini_error", model, status: lastStatus, ms: Date.now() - t0, message: lastMessage }));
      return { ok: false as const, status: lastStatus, message: lastMessage, triedModels };
    }
  };

  for (const model of candidates) {
    const out = await tryModel(model);
    if (out) return out;
  }

  if (saw404) {
    const available = await listAvailableFlashModels(apiKey);
    console.log(JSON.stringify({ event: "gemini_models_discovered", count: available.length, models: available }));
    const extra = available.filter((m) => !triedModels.includes(m));
    for (const model of extra.slice(0, 2)) {
      const out = await tryModel(model);
      if (out) return out;
    }
    if (available.length > 0) {
      lastMessage = `${lastMessage} (Usable flash models: ${available.join(", ")})`;
    }
  }

  return { ok: false, status: lastStatus, message: lastMessage, triedModels };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, 405);
  }

  const apiKey = Deno.env.get("GEMINI_API_KEY")?.trim();
  if (!apiKey) {
    return jsonResponse(
      { error: "GEMINI_API_KEY secret is not configured in Supabase Edge Function Secrets." },
      500,
    );
  }

  let body: ProxyRequest;
  try {
    body = (await req.json()) as ProxyRequest;
  } catch {
    return jsonResponse({ error: "Invalid JSON body" }, 400);
  }

  if (body.action === "health") {
    const available = await listAvailableFlashModels(apiKey);
    return jsonResponse({
      keyPresent: true,
      availableFlashModels: available,
    });
  }

  if (body.action === "meal_analysis") {
    if (!body.base64Image) {
      return jsonResponse({ error: "base64Image is required" }, 400);
    }
    const prompt = [
      `You are a certified sports nutritionist inside ${body.appName || "FitPulse"} (${body.gymName || "the gym"}).`,
      `Analyze this ${body.mealType || "meal"} photo${body.notes ? ` (user note: "${body.notes}")` : ""}.`,
      "Estimate realistic portion calories and macronutrients accurately.",
      "Respond ONLY with raw valid JSON matching this exact schema (no markdown):",
      '{"dishName":"string","calories":number,"proteinG":number,"carbsG":number,"fatG":number,"fiberG":number,"healthScore":number,"detectedItems":["item1","item2"],"insights":["short actionable nutrition insight 1","insight 2","insight 3"]}',
    ].join("\n");

    const res = await callGeminiWithFallback(apiKey, body.model, {
      contents: [
        {
          parts: [
            { text: prompt },
            {
              inline_data: {
                mime_type: body.mimeType || "image/jpeg",
                data: body.base64Image,
              },
            },
          ],
        },
      ],
      generationConfig: {
        temperature: 0.25,
        responseMimeType: "application/json",
      },
    });

    if (!res.ok) {
      return jsonResponse(
        { error: `Gemini Vision error (${res.status}): ${res.message}`, triedModels: res.triedModels },
        res.status >= 400 && res.status < 600 ? res.status : 502,
      );
    }

    const candidates = res.data.candidates as Array<{ content?: { parts?: Array<{ text?: string }> } }> | undefined;
    const rawText = candidates?.[0]?.content?.parts?.[0]?.text ?? "";
    const parsed = extractJsonObject(rawText);
    if (!parsed) {
      return jsonResponse({ error: "Unable to parse nutrition JSON from AI response." }, 502);
    }

    return jsonResponse({
      dishName: String(parsed.dishName || `${body.mealType || "Meal"}`),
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
      source: "gemini",
      model: res.model,
    });
  }

  if (body.action === "chat") {
    if (!body.userText?.trim()) {
      return jsonResponse({ error: "userText is required" }, 400);
    }
    const normalizedTurns: Array<{ role: "user" | "model"; parts: Array<{ text: string }> }> = [];
    for (const m of (body.history ?? []).slice(-8)) {
      const role = m.sender === "user" ? "user" : "model";
      if (normalizedTurns.length === 0 && role === "model") continue;
      if (normalizedTurns.length > 0 && normalizedTurns[normalizedTurns.length - 1].role === role) {
        normalizedTurns[normalizedTurns.length - 1].parts[0].text += `\n${m.text}`;
      } else {
        normalizedTurns.push({ role, parts: [{ text: m.text }] });
      }
    }
    if (normalizedTurns.length > 0 && normalizedTurns[normalizedTurns.length - 1].role === "user") {
      normalizedTurns[normalizedTurns.length - 1].parts[0].text += `\n${body.userText.trim()}`;
    } else {
      normalizedTurns.push({ role: "user", parts: [{ text: body.userText.trim() }] });
    }

    const res = await callGeminiWithFallback(apiKey, body.model, {
      ...(body.systemInstruction
        ? { system_instruction: { parts: [{ text: body.systemInstruction }] } }
        : {}),
      contents: normalizedTurns,
      generationConfig: {
        temperature: 0.6,
        maxOutputTokens: 320,
      },
    });

    if (!res.ok) {
      return jsonResponse(
        { error: `Gemini Chat error (${res.status}): ${res.message}`, triedModels: res.triedModels },
        res.status >= 400 && res.status < 600 ? res.status : 502,
      );
    }

    const candidates = res.data.candidates as Array<{ content?: { parts?: Array<{ text?: string }> } }> | undefined;
    const replyText = candidates?.[0]?.content?.parts?.[0]?.text?.trim() ?? "";
    if (!replyText) {
      return jsonResponse({ error: "AI returned an empty response." }, 502);
    }

    return jsonResponse({ text: replyText, source: "gemini", model: res.model });
  }

  return jsonResponse({ error: "Unsupported action" }, 400);
});
