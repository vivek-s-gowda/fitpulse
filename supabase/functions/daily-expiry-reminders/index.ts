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

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceRoleKey) {
    return json({ error: "Server Supabase env vars missing." }, 500);
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey);
  const now = new Date();
  const today = now.toISOString().slice(0, 10);
  const in5Days = new Date(now.getTime() + 5 * 86400000).toISOString().slice(0, 10);

  // Find active memberships expiring in 0..5 days
  const { data: expiring, error: memErr } = await adminClient
    .from("memberships")
    .select("tenant_id, user_id, plan_name, expires_at")
    .eq("status", "active")
    .gte("expires_at", today)
    .lte("expires_at", in5Days);

  if (memErr) {
    return json({ error: memErr.message }, 500);
  }

  if (!expiring || expiring.length === 0) {
    return json({ success: true, sentCount: 0, matchedMembers: 0 });
  }

  const userIds = Array.from(new Set(expiring.map((m) => String(m.user_id))));
  const { data: profiles } = await adminClient
    .from("profiles")
    .select("id, tenant_id, expo_push_token")
    .in("id", userIds)
    .not("expo_push_token", "is", null);

  const tokenMap = new Map<string, string>();
  (profiles ?? []).forEach((p) => {
    if (p.expo_push_token) tokenMap.set(String(p.id), String(p.expo_push_token));
  });

  const messages: Array<{ to: string; sound: string; title: string; body: string }> = [];
  const tenantCounts = new Map<string, number>();

  for (const m of expiring) {
    const uid = String(m.user_id);
    const tid = String(m.tenant_id);
    const token = tokenMap.get(uid);
    if (!token) continue;

    const expMs = new Date(`${m.expires_at}T00:00:00Z`).getTime();
    const todayMs = new Date(`${today}T00:00:00Z`).getTime();
    const daysLeft = Math.max(0, Math.round((expMs - todayMs) / 86400000));

    const title =
      daysLeft === 0
        ? "Membership Expires Today"
        : `Plan Expiring in ${daysLeft} Day${daysLeft === 1 ? "" : "s"}`;
    const body =
      daysLeft === 0
        ? `Your ${m.plan_name} expires today. Renew at the front desk to keep gym & QR check-in access.`
        : `Your ${m.plan_name} expires on ${m.expires_at}. Renew early to avoid losing access.`;

    messages.push({ to: token, sound: "default", title, body });
    tenantCounts.set(tid, (tenantCounts.get(tid) ?? 0) + 1);
  }

  let sentCount = 0;
  for (let i = 0; i < messages.length; i += 100) {
    const chunk = messages.slice(i, i + 100);
    try {
      const res = await fetch(EXPO_PUSH_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(chunk),
      });
      if (res.ok) sentCount += chunk.length;
    } catch {
      // Ignore transient network errors
    }
  }

  for (const [tid, count] of tenantCounts.entries()) {
    await adminClient.from("notification_broadcasts").insert({
      tenant_id: tid,
      audience: "expiring_5d",
      title: "Daily Plan Expiry Reminder",
      body: `Automated 5-day expiry reminder sent to ${count} member device(s).`,
      sent_count: count,
    });
  }

  return json({ success: true, sentCount, matchedMembers: expiring.length });
});
