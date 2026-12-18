import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";

const corsHeaders: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const USERNAME_RE = /^[a-z0-9._-]{3,24}$/;
const HEX_COLOR_RE = /^#[0-9A-Fa-f]{6}$/;
const SYNTHETIC_EMAIL_DOMAIN = Deno.env.get("SYNTHETIC_EMAIL_DOMAIN") ?? "team.local";
const MAX_AVATAR_BYTES = 5 * 1024 * 1024;

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function generateRoomKey(roomSlot: string): string {
  const prefix =
    roomSlot === "member_room_1" ? "RM1" : roomSlot === "member_room_2" ? "RM2" : "ADM";
  const bytes = new Uint8Array(4);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase();
  return `${prefix}-${hex}`;
}

async function clearSlotOccupant(
  adminClient: SupabaseClient,
  roomSlot: string,
  excludeUserId?: string,
): Promise<void> {
  let profileQuery = adminClient
    .from("profiles")
    .update({ room_slot: null })
    .eq("room_slot", roomSlot);
  let grantQuery = adminClient
    .from("room_access_grants")
    .delete()
    .eq("room_slot", roomSlot);
  if (excludeUserId) {
    profileQuery = profileQuery.neq("id", excludeUserId);
    grantQuery = grantQuery.neq("user_id", excludeUserId);
  }
  await profileQuery;
  await grantQuery;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return jsonResponse({ detail: "Method not allowed." }, 405);
  }

  const supabaseUrl = (Deno.env.get("SUPABASE_URL") ?? "").replace(/\/$/, "");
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

  const { data: caller, error: callerError } = await adminClient
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();

  if (callerError || !caller || !caller.is_active) {
    return jsonResponse({ detail: "Account is inactive or missing profile." }, 403);
  }
  if (caller.role !== "admin") {
    return jsonResponse({ detail: "Administrator role required." }, 403);
  }

  const contentType = req.headers.get("content-type") ?? "";

  // Handle multipart avatar upload
  if (contentType.includes("multipart/form-data")) {
    const form = await req.formData();
    const userId = String(form.get("user_id") ?? "").trim();
    const file = form.get("file");

    if (!userId || !(file instanceof File)) {
      return jsonResponse({ detail: "Missing user_id or avatar file." }, 422);
    }
    const extMap: Record<string, string> = {
      "image/png": "png",
      "image/jpeg": "jpg",
      "image/webp": "webp",
    };
    const ext = extMap[file.type];
    if (!ext) {
      return jsonResponse(
        { detail: "Only PNG, JPEG, or WEBP avatar images are supported." },
        422,
      );
    }
    if (file.size > MAX_AVATAR_BYTES) {
      return jsonResponse({ detail: "Avatar image must be 5MB or smaller." }, 413);
    }

    const objectPath = `${userId}/avatar.${ext}`;
    const bytes = new Uint8Array(await file.arrayBuffer());
    const { error: uploadErr } = await adminClient.storage
      .from("avatars")
      .upload(objectPath, bytes, { contentType: file.type, upsert: true });
    if (uploadErr) {
      return jsonResponse({ detail: uploadErr.message }, 400);
    }

    const publicUrl = `${supabaseUrl}/storage/v1/object/public/avatars/${objectPath}?v=${Date.now()}`;
    const { data: updated, error: updErr } = await adminClient
      .from("profiles")
      .update({ avatar_url: publicUrl })
      .eq("id", userId)
      .select("*")
      .maybeSingle();
    if (updErr || !updated) {
      return jsonResponse({ detail: updErr?.message ?? "User profile not found." }, 400);
    }

    const { data: grant } = await adminClient
      .from("room_access_grants")
      .select("access_key")
      .eq("user_id", userId)
      .maybeSingle();

    return jsonResponse({ ...updated, room_access_key: grant?.access_key ?? null }, 200);
  }

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return jsonResponse({ detail: "Invalid JSON payload." }, 400);
  }

  const action = String(body.action ?? "").trim();

  if (action === "list") {
    const { data: profiles, error: listErr } = await adminClient
      .from("profiles")
      .select("*")
      .order("created_at", { ascending: false });
    if (listErr) {
      return jsonResponse({ detail: listErr.message }, 400);
    }
    const { data: grants, error: grantErr } = await adminClient
      .from("room_access_grants")
      .select("user_id, access_key");
    if (grantErr) {
      return jsonResponse({ detail: grantErr.message }, 400);
    }
    const grantMap = new Map<string, string>();
    for (const g of grants ?? []) {
      grantMap.set(g.user_id, g.access_key);
    }
    const merged = (profiles ?? []).map((p) => ({
      ...p,
      room_access_key: grantMap.get(p.id) ?? null,
    }));
    return jsonResponse(merged, 200);
  }

  if (action === "create") {
    const username = String(body.username ?? "").trim().toLowerCase();
    const password = String(body.password ?? "");
    const fullName = String(body.full_name ?? "").trim();
    const role = body.role === "admin" ? "admin" : "member";
    const division = String(body.division ?? "General").trim() || "General";
    const avatarColor =
      typeof body.avatar_color === "string" && HEX_COLOR_RE.test(body.avatar_color)
        ? body.avatar_color
        : "#3F7D58";
    const rawSlot = body.room_slot;
    const roomSlot =
      rawSlot === "admin_room" ||
      rawSlot === "member_room_1" ||
      rawSlot === "member_room_2"
        ? rawSlot
        : null;
    const roomAccessEnabled =
      typeof body.room_access_enabled === "boolean" ? body.room_access_enabled : true;
    const requestedKey =
      typeof body.room_access_key === "string" ? body.room_access_key.trim().toUpperCase() : "";

    if (!USERNAME_RE.test(username)) {
      return jsonResponse(
        {
          detail:
            "Username must be 3-24 characters (lowercase letters, digits, ., _, -).",
        },
        422,
      );
    }
    if (password.length < 6 || password.length > 128) {
      return jsonResponse({ detail: "Password must be at least 6 characters." }, 422);
    }
    if (fullName.length < 2) {
      return jsonResponse({ detail: "Full name must be at least 2 characters." }, 422);
    }

    const { data: existing } = await adminClient
      .from("profiles")
      .select("id")
      .eq("username", username)
      .maybeSingle();
    if (existing) {
      return jsonResponse({ detail: `Username '${username}' is already taken.` }, 409);
    }

    if (roomSlot) {
      await clearSlotOccupant(adminClient, roomSlot);
    }

    const email = `${username}@${SYNTHETIC_EMAIL_DOMAIN}`;
    const { data: authCreated, error: createAuthErr } =
      await adminClient.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { username, full_name: fullName },
      });
    if (createAuthErr || !authCreated.user) {
      return jsonResponse(
        { detail: createAuthErr?.message ?? "Failed to create Auth user." },
        400,
      );
    }

    const newUserId = authCreated.user.id;
    const { data: createdProfile, error: profErr } = await adminClient
      .from("profiles")
      .insert({
        id: newUserId,
        username,
        full_name: fullName,
        role,
        division,
        avatar_color: avatarColor,
        room_slot: roomSlot,
        room_access_enabled: roomAccessEnabled,
        is_active: true,
      })
      .select("*")
      .single();

    if (profErr || !createdProfile) {
      await adminClient.auth.admin.deleteUser(newUserId);
      return jsonResponse(
        { detail: profErr?.message ?? "Failed to create profile row." },
        400,
      );
    }

    let assignedKey: string | null = null;
    if (roomSlot === "member_room_1" || roomSlot === "member_room_2") {
      assignedKey = requestedKey.length >= 4 ? requestedKey : generateRoomKey(roomSlot);
      await adminClient
        .from("room_access_grants")
        .delete()
        .eq("room_slot", roomSlot)
        .neq("user_id", newUserId);
      await adminClient.from("room_access_grants").upsert(
        {
          user_id: newUserId,
          room_slot: roomSlot,
          access_key: assignedKey,
          is_enabled: roomAccessEnabled,
          updated_by: caller.id,
        },
        { onConflict: "user_id" },
      );
    }

    return jsonResponse({ ...createdProfile, room_access_key: assignedKey }, 201);
  }

  if (action === "update") {
    const userId = String(body.user_id ?? "").trim();
    if (!userId) {
      return jsonResponse({ detail: "Missing user_id." }, 422);
    }
    if (userId === caller.id && body.is_active === false) {
      return jsonResponse(
        { detail: "Admins cannot deactivate their own account." },
        400,
      );
    }

    const profileUpdates: Record<string, unknown> = {};
    if (typeof body.full_name === "string" && body.full_name.trim().length >= 2) {
      profileUpdates.full_name = body.full_name.trim();
    }
    if (body.role === "admin" || body.role === "member") {
      profileUpdates.role = body.role;
    }
    if (typeof body.division === "string" && body.division.trim().length >= 2) {
      profileUpdates.division = body.division.trim();
    }
    if (typeof body.avatar_color === "string" && HEX_COLOR_RE.test(body.avatar_color)) {
      profileUpdates.avatar_color = body.avatar_color;
    }
    if ("room_slot" in body) {
      const s = body.room_slot;
      profileUpdates.room_slot =
        s === "admin_room" || s === "member_room_1" || s === "member_room_2" ? s : null;
    }
    if (typeof body.room_access_enabled === "boolean") {
      profileUpdates.room_access_enabled = body.room_access_enabled;
    }
    if (typeof body.is_active === "boolean") {
      profileUpdates.is_active = body.is_active;
      const banDuration = body.is_active ? "none" : "876000h";
      const { error: banErr } = await adminClient.auth.admin.updateUserById(userId, {
        ban_duration: banDuration,
      });
      if (banErr) {
        return jsonResponse({ detail: banErr.message }, 400);
      }
    }

    if (typeof profileUpdates.room_slot === "string") {
      await clearSlotOccupant(adminClient, profileUpdates.room_slot, userId);
    }

    let updatedRow: Record<string, unknown> | null = null;
    if (Object.keys(profileUpdates).length > 0) {
      const { data, error } = await adminClient
        .from("profiles")
        .update(profileUpdates)
        .eq("id", userId)
        .select("*")
        .maybeSingle();
      if (error) {
        return jsonResponse({ detail: error.message }, 400);
      }
      updatedRow = data;
    } else {
      const { data, error } = await adminClient
        .from("profiles")
        .select("*")
        .eq("id", userId)
        .maybeSingle();
      if (error) {
        return jsonResponse({ detail: error.message }, 400);
      }
      updatedRow = data;
    }

    if (!updatedRow) {
      return jsonResponse({ detail: "User profile not found." }, 404);
    }

    const effectiveSlot = updatedRow.room_slot;
    const effectiveEnabled = Boolean(updatedRow.room_access_enabled ?? true);
    const hasKeyOverride = "room_access_key" in body;
    const requestedKey =
      typeof body.room_access_key === "string" ? body.room_access_key.trim().toUpperCase() : "";

    let assignedKey: string | null = null;
    if (effectiveSlot === "member_room_1" || effectiveSlot === "member_room_2") {
      const { data: existingGrant } = await adminClient
        .from("room_access_grants")
        .select("*")
        .eq("user_id", userId)
        .maybeSingle();

      if (requestedKey.length >= 4) {
        assignedKey = requestedKey;
      } else if (
        hasKeyOverride ||
        !existingGrant ||
        existingGrant.room_slot !== effectiveSlot
      ) {
        assignedKey = generateRoomKey(effectiveSlot);
      } else {
        assignedKey = String(existingGrant.access_key);
      }

      await adminClient
        .from("room_access_grants")
        .delete()
        .eq("room_slot", effectiveSlot)
        .neq("user_id", userId);

      await adminClient.from("room_access_grants").upsert(
        {
          user_id: userId,
          room_slot: effectiveSlot,
          access_key: assignedKey,
          is_enabled: effectiveEnabled,
          updated_by: caller.id,
        },
        { onConflict: "user_id" },
      );
    } else {
      await adminClient.from("room_access_grants").delete().eq("user_id", userId);
    }

    return jsonResponse({ ...updatedRow, room_access_key: assignedKey }, 200);
  }

  if (action === "reset_password") {
    const userId = String(body.user_id ?? "").trim();
    const newPassword = String(body.password ?? "");
    if (!userId || newPassword.length < 6 || newPassword.length > 128) {
      return jsonResponse({ detail: "Password must be at least 6 characters." }, 422);
    }
    const { error } = await adminClient.auth.admin.updateUserById(userId, {
      password: newPassword,
    });
    if (error) {
      return jsonResponse({ detail: error.message }, 400);
    }
    return jsonResponse({ status: "password_updated" }, 200);
  }

  return jsonResponse({ detail: `Unknown action '${action}'.` }, 400);
});
