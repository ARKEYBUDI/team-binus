import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function timingSafeEqualUpper(a: string, b: string): boolean {
  const normA = new TextEncoder().encode(a.trim().toUpperCase());
  const normB = new TextEncoder().encode(b.trim().toUpperCase());
  if (normA.length !== normB.length) {
    return false;
  }
  let diff = 0;
  for (let i = 0; i < normA.length; i += 1) {
    diff |= normA[i] ^ normB[i];
  }
  return diff === 0;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return jsonResponse({ detail: "Method not allowed." }, 405);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  if (!supabaseUrl || !serviceKey) {
    return jsonResponse({ detail: "Supabase Edge runtime environment is incomplete." }, 500);
  }

  const authHeader = req.headers.get("Authorization") ?? "";
  const token = authHeader.replace(/^Bearer\s+/i, "").trim();
  if (!token) {
    return jsonResponse({ detail: "Missing authorization token." }, 401);
  }

  const adminClient = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const {
    data: { user },
    error: authError,
  } = await adminClient.auth.getUser(token);
  if (authError || !user) {
    return jsonResponse({ detail: "Invalid or expired session token." }, 401);
  }

  const { data: profile, error: profileError } = await adminClient
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();

  if (profileError || !profile) {
    return jsonResponse({ detail: "User profile not found." }, 403);
  }
  if (!profile.is_active) {
    return jsonResponse({ detail: "Account has been deactivated by an administrator." }, 403);
  }

  let body: { room_slot?: unknown; access_key?: unknown };
  try {
    body = (await req.json()) as { room_slot?: unknown; access_key?: unknown };
  } catch {
    return jsonResponse({ detail: "Invalid JSON body." }, 400);
  }

  const roomSlot = typeof body.room_slot === "string" ? body.room_slot.trim() : "";
  const accessKey = typeof body.access_key === "string" ? body.access_key.trim() : "";

  if (!["admin_room", "member_room_1", "member_room_2"].includes(roomSlot)) {
    return jsonResponse({ detail: "Invalid room_slot." }, 422);
  }

  if (profile.role === "admin") {
    return jsonResponse({ room_slot: roomSlot, unlocked: true }, 200);
  }

  if (roomSlot === "admin_room") {
    return jsonResponse(
      { detail: "Ruang Admin hanya dapat diakses oleh administrator." },
      403,
    );
  }

  if (!profile.room_access_enabled) {
    return jsonResponse(
      { detail: "Izin akses ruangan Anda sedang dinonaktifkan oleh admin." },
      403,
    );
  }

  if (profile.room_slot !== roomSlot) {
    return jsonResponse(
      { detail: "Anda tidak memiliki izin akses untuk ruangan ini." },
      403,
    );
  }

  const { data: grant, error: grantError } = await adminClient
    .from("room_access_grants")
    .select("*")
    .eq("user_id", profile.id)
    .maybeSingle();

  if (grantError || !grant || !grant.is_enabled || grant.room_slot !== roomSlot) {
    return jsonResponse(
      { detail: "Kunci atau izin akses ruangan belum aktif. Hubungi admin." },
      403,
    );
  }

  if (!accessKey || !timingSafeEqualUpper(accessKey, String(grant.access_key ?? ""))) {
    return jsonResponse({ detail: "Kunci akses ruangan tidak valid." }, 403);
  }

  return jsonResponse({ room_slot: roomSlot, unlocked: true }, 200);
});
