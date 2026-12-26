import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function isUuid(val?: string | null): boolean {
  return Boolean(
    val && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val),
  );
}

interface BroadcastRequest {
  audience: "all" | "expiring_soon" | "expiring_5d" | "inactive_5d" | "branch";
  branchId?: string;
  title: string;
  body: string;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return json({ error: "Method not allowed" }, 405);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const authHeader = req.headers.get("Authorization") ?? "";
  const jwt = authHeader.replace(/^Bearer\s+/i, "").trim();

  if (!supabaseUrl || !serviceRoleKey) {
    return json({ error: "Server Supabase env vars missing." }, 500);
  }
  if (!jwt) {
    return json({ error: "Missing Authorization token. Please sign in again." }, 401);
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey);
  const { data: userData, error: userErr } = await adminClient.auth.getUser(jwt);
  if (userErr || !userData?.user) {
    return json({ error: `Unauthorized: ${userErr?.message ?? "Invalid session"}` }, 401);
  }

  const { data: callerProfile, error: profErr } = await adminClient
    .from("profiles")
    .select("id, tenant_id, role")
    .eq("id", userData.user.id)
    .maybeSingle();

  if (
    profErr ||
    !callerProfile ||
    !["owner", "super_admin", "staff"].includes(String(callerProfile.role))
  ) {
    return json({ error: "Forbidden: owner or staff role required." }, 403);
  }

  let payload: BroadcastRequest;
  try {
    payload = (await req.json()) as BroadcastRequest;
  } catch {
    return json({ error: "Invalid JSON body" }, 400);
  }

  const title = (payload.title ?? "").trim();
  const body = (payload.body ?? "").trim();
  if (!title || !body) {
    return json({ error: "Title and body are required." }, 400);
  }

  const validBranchId =
    payload.audience === "branch" && isUuid(payload.branchId) ? payload.branchId! : null;

  let profileQuery = adminClient
    .from("profiles")
    .select("id, expo_push_token")
    .eq("tenant_id", callerProfile.tenant_id)
    .not("expo_push_token", "is", null);

  if (validBranchId) {
    profileQuery = profileQuery.eq("home_branch_id", validBranchId);
  }

  const { data: recipients } = await profileQuery;
  let targetIds = (recipients ?? []).map((r) => String(r.id));

  if (
    (payload.audience === "expiring_soon" || payload.audience === "expiring_5d") &&
    targetIds.length > 0
  ) {
    const daysWindow = payload.audience === "expiring_5d" ? 5 : 14;
    const today = new Date().toISOString().slice(0, 10);
    const until = new Date(Date.now() + daysWindow * 86400000).toISOString().slice(0, 10);
    const { data: expiring } = await adminClient
      .from("memberships")
      .select("user_id")
      .eq("tenant_id", callerProfile.tenant_id)
      .eq("status", "active")
      .gte("expires_at", today)
      .lte("expires_at", until);
    const expSet = new Set((expiring ?? []).map((e) => String(e.user_id)));
    targetIds = targetIds.filter((id) => expSet.has(id));
  } else if (payload.audience === "inactive_5d" && targetIds.length > 0) {
    const sinceIso = new Date(Date.now() - 5 * 86400000).toISOString();
    const { data: recentAtt } = await adminClient
      .from("attendance")
      .select("user_id")
      .eq("tenant_id", callerProfile.tenant_id)
      .gte("checked_in_at", sinceIso);
    const activeSet = new Set((recentAtt ?? []).map((a) => String(a.user_id)));
    targetIds = targetIds.filter((id) => !activeSet.has(id));
  }

  const targetSet = new Set(targetIds);
  const tokens = (recipients ?? [])
    .filter((r) => targetSet.has(String(r.id)) && r.expo_push_token)
    .map((r) => String(r.expo_push_token));

  let sentCount = 0;
  for (let i = 0; i < tokens.length; i += 100) {
    const chunk = tokens.slice(i, i + 100).map((to) => ({
      to,
      sound: "default",
      title,
      body,
    }));
    try {
      const pushRes = await fetch(EXPO_PUSH_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(chunk),
      });
      if (pushRes.ok) sentCount += chunk.length;
    } catch {
      // Continue saving broadcast log even if push gateway is temporarily unreachable
    }
  }

  const { error: insertErr } = await adminClient
    .from("notification_broadcasts")
    .insert({
      tenant_id: callerProfile.tenant_id,
      branch_id: validBranchId,
      created_by: callerProfile.id,
      audience: payload.audience,
      title,
      body,
      sent_count: sentCount,
    });

  if (insertErr) {
    return json({ error: `Broadcast log error: ${insertErr.message}` }, 500);
  }

  return json({ success: true, sentCount, matchedTokens: tokens.length });
});
