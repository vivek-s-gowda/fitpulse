import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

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

interface CreateMemberRequest {
  fullName: string;
  email: string;
  phone?: string;
  tempPassword: string;
  planName?: string;
  branchId?: string;
  expiresAt?: string;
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
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const authHeader = req.headers.get("Authorization") ?? "";

  if (!supabaseUrl || !serviceRoleKey || !anonKey) {
    return json({ error: "Server Supabase configuration missing." }, 500);
  }

  const userClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authHeader } },
  });
  const { data: userData, error: userErr } = await userClient.auth.getUser();
  if (userErr || !userData?.user) {
    return json({ error: "Unauthorized" }, 401);
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey);
  const { data: caller, error: callerErr } = await adminClient
    .from("profiles")
    .select("id, tenant_id, role")
    .eq("id", userData.user.id)
    .maybeSingle();

  if (
    callerErr ||
    !caller ||
    !["owner", "staff", "super_admin"].includes(String(caller.role))
  ) {
    return json({ error: "Forbidden: owner or staff role required." }, 403);
  }

  let body: CreateMemberRequest;
  try {
    body = (await req.json()) as CreateMemberRequest;
  } catch {
    return json({ error: "Invalid JSON body" }, 400);
  }

  const fullName = (body.fullName ?? "").trim();
  const email = (body.email ?? "").trim().toLowerCase();
  const tempPassword = body.tempPassword ?? "";
  const phone = (body.phone ?? "").trim() || null;

  if (!fullName) return json({ error: "Full name is required." }, 400);
  if (!email || !email.includes("@")) {
    return json({ error: "Valid email address is required." }, 400);
  }
  if (tempPassword.length < 8) {
    return json({ error: "Temporary password must be at least 8 characters." }, 400);
  }

  // Create Auth user with confirmed email and temporary password flag
  const { data: created, error: createErr } =
    await adminClient.auth.admin.createUser({
      email,
      password: tempPassword,
      email_confirm: true,
      user_metadata: {
        full_name: fullName,
        must_change_password: true,
      },
    });

  if (createErr || !created.user) {
    return json(
      { error: createErr?.message || "Unable to create member account." },
      400,
    );
  }

  const userId = created.user.id;
  const memberCode = `FP-${userId.replace(/-/g, "").slice(0, 8).toUpperCase()}`;

  // Resolve branch UUID inside caller's tenant if provided
  let homeBranchUuid: string | null = null;
  if (body.branchId) {
    const { data: branchRow } = await adminClient
      .from("branches")
      .select("id")
      .eq("tenant_id", caller.tenant_id)
      .or(`id.eq.${body.branchId},code.eq.${body.branchId}`)
      .maybeSingle();
    homeBranchUuid = branchRow?.id ?? null;
  }

  await adminClient.from("profiles").upsert({
    id: userId,
    tenant_id: caller.tenant_id,
    home_branch_id: homeBranchUuid,
    role: "member",
    full_name: fullName,
    email,
    phone_number: phone,
    member_code: memberCode,
    must_change_password: true,
    updated_at: new Date().toISOString(),
  });

  const expiresAt =
    body.expiresAt ||
    new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
  const planName = (body.planName ?? "Elite Pass").trim();

  await adminClient.from("memberships").insert({
    tenant_id: caller.tenant_id,
    user_id: userId,
    plan_name: planName,
    status: "active",
    starts_at: new Date().toISOString().slice(0, 10),
    expires_at: expiresAt,
  });

  await adminClient.from("audit_logs").insert({
    tenant_id: caller.tenant_id,
    actor_id: caller.id,
    action: "create_member_temp_password",
    entity_type: "profile",
    entity_id: userId,
    metadata: { email, plan_name: planName, expires_at: expiresAt },
  });

  return json({
    success: true,
    member: {
      id: userId,
      fullName,
      email,
      phone,
      memberCode,
      planName,
      expiresAt,
      mustChangePassword: true,
    },
  });
});
