import time
from typing import Any
from urllib.parse import quote

import httpx

from app.config import (
    SUPABASE_PUBLISHABLE_KEY,
    SUPABASE_SECRET_KEY,
    SUPABASE_URL,
)
from app.security import AuthUser, generate_room_access_key


class SupabaseError(Exception):
    def __init__(self, status_code: int, detail: str) -> None:
        super().__init__(detail)
        self.status_code = status_code
        self.detail = detail


def _extract_error_message(response: httpx.Response, fallback: str) -> str:
    try:
        data = response.json()
        if isinstance(data, dict):
            for key in ("msg", "message", "error_description", "error", "hint"):
                val = data.get(key)
                if isinstance(val, str) and val.strip():
                    return val.strip()
    except Exception:
        pass
    return fallback


class SupabaseService:
    def __init__(self) -> None:
        self._client = httpx.AsyncClient(timeout=15.0)

    def _url(self, path: str) -> str:
        return f"{SUPABASE_URL}{path}"

    def _anon_headers(
        self, access_token: str | None = None, extra: dict[str, str] | None = None
    ) -> dict[str, str]:
        headers = {
            "apikey": SUPABASE_PUBLISHABLE_KEY,
            "Content-Type": "application/json",
        }
        if access_token:
            headers["Authorization"] = f"Bearer {access_token}"
        elif SUPABASE_PUBLISHABLE_KEY and not SUPABASE_PUBLISHABLE_KEY.startswith("sb_"):
            headers["Authorization"] = f"Bearer {SUPABASE_PUBLISHABLE_KEY}"
        if extra:
            headers.update(extra)
        return headers

    def _service_headers(self, extra: dict[str, str] | None = None) -> dict[str, str]:
        headers = {
            "apikey": SUPABASE_SECRET_KEY,
            "Content-Type": "application/json",
        }
        # Only legacy JWT service_role keys are sent as Bearer tokens;
        # sb_secret_* keys must be sent on the apikey header only.
        if SUPABASE_SECRET_KEY and not SUPABASE_SECRET_KEY.startswith("sb_"):
            headers["Authorization"] = f"Bearer {SUPABASE_SECRET_KEY}"
        if extra:
            headers.update(extra)
        return headers

    # ------------------------------------------------------------------
    # Authentication
    # ------------------------------------------------------------------
    async def sign_in_with_password(self, email: str, password: str) -> dict[str, Any]:
        res = await self._client.post(
            self._url("/auth/v1/token?grant_type=password"),
            headers=self._anon_headers(),
            json={"email": email, "password": password},
        )
        if res.status_code >= 400:
            raise SupabaseError(
                401,
                _extract_error_message(res, "Invalid username or password."),
            )
        return res.json()

    async def refresh_session(self, refresh_token: str) -> dict[str, Any]:
        res = await self._client.post(
            self._url("/auth/v1/token?grant_type=refresh_token"),
            headers=self._anon_headers(),
            json={"refresh_token": refresh_token},
        )
        if res.status_code >= 400:
            raise SupabaseError(
                401,
                _extract_error_message(res, "Session refresh expired."),
            )
        return res.json()

    async def get_auth_user(self, access_token: str) -> dict[str, Any]:
        res = await self._client.get(
            self._url("/auth/v1/user"),
            headers=self._anon_headers(access_token),
        )
        if res.status_code >= 400:
            raise SupabaseError(401, "Invalid or expired authentication token.")
        return res.json()

    async def get_profile_by_id(
        self, user_id: str, access_token: str | None = None
    ) -> dict[str, Any] | None:
        headers = (
            self._anon_headers(access_token)
            if access_token
            else self._service_headers()
        )
        res = await self._client.get(
            self._url(f"/rest/v1/profiles?id=eq.{quote(user_id)}&select=*"),
            headers=headers,
        )
        if res.status_code >= 400:
            raise SupabaseError(
                res.status_code,
                _extract_error_message(res, "Failed to load user profile."),
            )
        rows = res.json()
        if not rows:
            return None
        return rows[0]

    async def verify_token_and_load_profile(self, access_token: str) -> AuthUser:
        auth_user = await self.get_auth_user(access_token)
        user_id = auth_user.get("id")
        if not isinstance(user_id, str) or not user_id:
            raise SupabaseError(401, "Invalid user payload in token.")

        profile = await self.get_profile_by_id(user_id, access_token=None)
        if profile is None:
            raise SupabaseError(403, "User profile has not been provisioned.")
        if not profile.get("is_active", False):
            raise SupabaseError(403, "Account has been deactivated by an administrator.")

        return AuthUser(
            id=profile["id"],
            username=profile["username"],
            full_name=profile["full_name"],
            role=profile["role"],
            division=profile["division"],
            avatar_url=profile.get("avatar_url"),
            avatar_color=profile.get("avatar_color", "#3F7D58"),
            room_slot=profile.get("room_slot"),
            is_active=bool(profile.get("is_active", True)),
            access_token=access_token,
            room_access_enabled=bool(profile.get("room_access_enabled", True)),
        )

    # ------------------------------------------------------------------
    # Admin User Management (Secret / Service Role Key Only)
    # ------------------------------------------------------------------
    async def admin_list_users(self) -> list[dict[str, Any]]:
        res = await self._client.get(
            self._url("/rest/v1/profiles?select=*&order=created_at.desc"),
            headers=self._service_headers(),
        )
        if res.status_code >= 400:
            raise SupabaseError(
                res.status_code,
                _extract_error_message(res, "Failed to fetch users."),
            )
        return res.json()

    async def admin_list_access_grants(self) -> list[dict[str, Any]]:
        res = await self._client.get(
            self._url("/rest/v1/room_access_grants?select=*"),
            headers=self._service_headers(),
        )
        if res.status_code >= 400:
            raise SupabaseError(
                res.status_code,
                _extract_error_message(res, "Failed to fetch room access grants."),
            )
        return res.json()

    async def get_access_grant_by_user(self, user_id: str) -> dict[str, Any] | None:
        res = await self._client.get(
            self._url(
                f"/rest/v1/room_access_grants?user_id=eq.{quote(user_id)}&select=*&limit=1"
            ),
            headers=self._service_headers(),
        )
        if res.status_code >= 400:
            raise SupabaseError(
                res.status_code,
                _extract_error_message(res, "Failed to load room access grant."),
            )
        rows = res.json()
        return rows[0] if rows else None

    async def admin_upsert_access_grant(
        self,
        user_id: str,
        room_slot: str,
        access_key: str,
        is_enabled: bool = True,
        updated_by: str | None = None,
    ) -> dict[str, Any]:
        # Release any stale grant bound to this room_slot on another user
        await self._client.delete(
            self._url(
                f"/rest/v1/room_access_grants?room_slot=eq.{quote(room_slot)}&user_id=neq.{quote(user_id)}"
            ),
            headers=self._service_headers(),
        )
        payload: dict[str, Any] = {
            "user_id": user_id,
            "room_slot": room_slot,
            "access_key": access_key,
            "is_enabled": is_enabled,
        }
        if updated_by:
            payload["updated_by"] = updated_by
        res = await self._client.post(
            self._url("/rest/v1/room_access_grants?on_conflict=user_id"),
            headers=self._service_headers(
                {"Prefer": "resolution=merge-duplicates,return=representation"}
            ),
            json=payload,
        )
        if res.status_code >= 400:
            raise SupabaseError(
                res.status_code,
                _extract_error_message(res, "Failed to save room access grant."),
            )
        rows = res.json()
        return rows[0] if rows else payload

    async def admin_delete_access_grant(self, user_id: str) -> None:
        res = await self._client.delete(
            self._url(f"/rest/v1/room_access_grants?user_id=eq.{quote(user_id)}"),
            headers=self._service_headers(),
        )
        if res.status_code >= 400:
            raise SupabaseError(
                res.status_code,
                _extract_error_message(res, "Failed to clear room access grant."),
            )

    async def _clear_room_slot_occupant(
        self, room_slot: str, exclude_user_id: str | None = None
    ) -> None:
        query = f"/rest/v1/profiles?room_slot=eq.{quote(room_slot)}"
        grant_query = f"/rest/v1/room_access_grants?room_slot=eq.{quote(room_slot)}"
        if exclude_user_id:
            query += f"&id=neq.{quote(exclude_user_id)}"
            grant_query += f"&user_id=neq.{quote(exclude_user_id)}"
        await self._client.patch(
            self._url(query),
            headers=self._service_headers(),
            json={"room_slot": None},
        )
        await self._client.delete(
            self._url(grant_query),
            headers=self._service_headers(),
        )

    async def admin_create_user(
        self,
        email: str,
        username: str,
        password: str,
        full_name: str,
        role: str,
        division: str,
        avatar_color: str,
        room_slot: str | None = None,
        room_access_enabled: bool | None = None,
        room_access_key: str | None = None,
        updated_by: str | None = None,
    ) -> dict[str, Any]:
        existing = await self._client.get(
            self._url(f"/rest/v1/profiles?username=eq.{quote(username)}&select=id"),
            headers=self._service_headers(),
        )
        if existing.status_code < 400 and existing.json():
            raise SupabaseError(409, f"Username '{username}' is already taken.")

        if room_slot:
            await self._clear_room_slot_occupant(room_slot)

        effective_access_enabled = True if room_access_enabled is None else bool(room_access_enabled)

        auth_res = await self._client.post(
            self._url("/auth/v1/admin/users"),
            headers=self._service_headers(),
            json={
                "email": email,
                "password": password,
                "email_confirm": True,
                "user_metadata": {"username": username, "full_name": full_name},
            },
        )
        if auth_res.status_code >= 400:
            raise SupabaseError(
                auth_res.status_code,
                _extract_error_message(auth_res, "Failed to create Supabase Auth user."),
            )
        auth_data = auth_res.json()
        user_id = auth_data.get("id")
        if not user_id:
            raise SupabaseError(500, "Supabase Auth did not return a user ID.")

        profile_res = await self._client.post(
            self._url("/rest/v1/profiles"),
            headers=self._service_headers({"Prefer": "return=representation"}),
            json={
                "id": user_id,
                "username": username,
                "full_name": full_name,
                "role": role,
                "division": division,
                "avatar_color": avatar_color,
                "room_slot": room_slot,
                "room_access_enabled": effective_access_enabled,
                "is_active": True,
            },
        )
        if profile_res.status_code >= 400:
            await self._client.delete(
                self._url(f"/auth/v1/admin/users/{quote(user_id)}"),
                headers=self._service_headers(),
            )
            raise SupabaseError(
                profile_res.status_code,
                _extract_error_message(profile_res, "Failed to create profile row."),
            )

        row = profile_res.json()[0]
        assigned_key: str | None = None
        if room_slot in {"member_room_1", "member_room_2"}:
            assigned_key = (
                room_access_key.strip().upper()
                if room_access_key and room_access_key.strip()
                else generate_room_access_key(room_slot)
            )
            await self.admin_upsert_access_grant(
                user_id=user_id,
                room_slot=room_slot,
                access_key=assigned_key,
                is_enabled=effective_access_enabled,
                updated_by=updated_by,
            )
        row["room_access_key"] = assigned_key
        return row

    async def admin_update_user(
        self,
        user_id: str,
        updates: dict[str, Any],
        updated_by: str | None = None,
    ) -> dict[str, Any]:
        profile_updates = dict(updates)
        requested_key = profile_updates.pop("room_access_key", None)
        has_key_override = "room_access_key" in updates

        if profile_updates.get("room_slot"):
            await self._clear_room_slot_occupant(
                profile_updates["room_slot"], exclude_user_id=user_id
            )

        if "is_active" in profile_updates:
            ban_duration = "none" if profile_updates["is_active"] else "876000h"
            ban_res = await self._client.put(
                self._url(f"/auth/v1/admin/users/{quote(user_id)}"),
                headers=self._service_headers(),
                json={"ban_duration": ban_duration},
            )
            if ban_res.status_code >= 400:
                raise SupabaseError(
                    ban_res.status_code,
                    _extract_error_message(ban_res, "Failed to update Auth active status."),
                )

        if profile_updates:
            res = await self._client.patch(
                self._url(f"/rest/v1/profiles?id=eq.{quote(user_id)}"),
                headers=self._service_headers({"Prefer": "return=representation"}),
                json=profile_updates,
            )
            if res.status_code >= 400:
                raise SupabaseError(
                    res.status_code,
                    _extract_error_message(res, "Failed to update profile."),
                )
            rows = res.json()
            if not rows:
                raise SupabaseError(404, "User profile not found.")
            row = rows[0]
        else:
            existing_row = await self.get_profile_by_id(user_id)
            if existing_row is None:
                raise SupabaseError(404, "User profile not found.")
            row = existing_row

        effective_slot = row.get("room_slot")
        effective_enabled = bool(row.get("room_access_enabled", True))
        if effective_slot in {"member_room_1", "member_room_2"}:
            existing_grant = await self.get_access_grant_by_user(user_id)
            if requested_key and str(requested_key).strip():
                effective_key = str(requested_key).strip().upper()
            elif (
                has_key_override
                or existing_grant is None
                or existing_grant.get("room_slot") != effective_slot
            ):
                effective_key = generate_room_access_key(effective_slot)
            else:
                effective_key = existing_grant["access_key"]

            await self.admin_upsert_access_grant(
                user_id=user_id,
                room_slot=effective_slot,
                access_key=effective_key,
                is_enabled=effective_enabled,
                updated_by=updated_by,
            )
            row["room_access_key"] = effective_key
        else:
            await self.admin_delete_access_grant(user_id)
            row["room_access_key"] = None

        return row

    async def admin_reset_password(self, user_id: str, new_password: str) -> None:
        res = await self._client.put(
            self._url(f"/auth/v1/admin/users/{quote(user_id)}"),
            headers=self._service_headers(),
            json={"password": new_password},
        )
        if res.status_code >= 400:
            raise SupabaseError(
                res.status_code,
                _extract_error_message(res, "Failed to reset password."),
            )

    async def admin_upload_avatar(
        self,
        user_id: str,
        ext: str,
        content: bytes,
        content_type: str,
    ) -> dict[str, Any]:
        object_path = f"{user_id}/avatar.{ext}"
        headers = self._service_headers(
            {
                "Content-Type": content_type,
                "x-upsert": "true",
            }
        )
        upload_res = await self._client.post(
            self._url(f"/storage/v1/object/avatars/{object_path}"),
            headers=headers,
            content=content,
        )
        if upload_res.status_code >= 400:
            raise SupabaseError(
                upload_res.status_code,
                _extract_error_message(upload_res, "Failed to upload avatar to Supabase Storage."),
            )

        public_url = self._url(
            f"/storage/v1/object/public/avatars/{object_path}?v={int(time.time())}"
        )
        return await self.admin_update_user(user_id, {"avatar_url": public_url})

    # ------------------------------------------------------------------
    # RLS-Enforced User JWT Operations
    # ------------------------------------------------------------------
    async def list_active_profiles(self, access_token: str) -> list[dict[str, Any]]:
        res = await self._client.get(
            self._url("/rest/v1/profiles?is_active=eq.true&select=*&order=full_name.asc"),
            headers=self._anon_headers(access_token),
        )
        if res.status_code >= 400:
            raise SupabaseError(
                res.status_code,
                _extract_error_message(res, "Failed to load gallery profiles."),
            )
        return res.json()

    async def list_links(
        self,
        access_token: str,
        provider: str | None = None,
        search: str | None = None,
    ) -> list[dict[str, Any]]:
        query = "/rest/v1/workspace_links?select=*,profiles(full_name,username)&order=created_at.desc"
        if provider and provider != "all":
            query += f"&provider=eq.{quote(provider)}"
        res = await self._client.get(
            self._url(query),
            headers=self._anon_headers(access_token),
        )
        if res.status_code >= 400:
            raise SupabaseError(
                res.status_code,
                _extract_error_message(res, "Failed to load links."),
            )
        rows = res.json()
        if search:
            q = search.strip().lower()
            rows = [
                row
                for row in rows
                if q in row.get("title", "").lower()
                or q in row.get("category", "").lower()
                or q in row.get("url", "").lower()
            ]
        return rows

    async def create_link(
        self,
        access_token: str,
        title: str,
        url: str,
        provider: str,
        category: str,
        uploaded_by: str,
    ) -> dict[str, Any]:
        res = await self._client.post(
            self._url("/rest/v1/workspace_links?select=*,profiles(full_name,username)"),
            headers=self._anon_headers(access_token, {"Prefer": "return=representation"}),
            json={
                "title": title,
                "url": url,
                "provider": provider,
                "category": category,
                "uploaded_by": uploaded_by,
            },
        )
        if res.status_code >= 400:
            raise SupabaseError(
                res.status_code,
                _extract_error_message(res, "Failed to create resource link."),
            )
        return res.json()[0]

    async def delete_link(self, access_token: str, link_id: str) -> None:
        res = await self._client.delete(
            self._url(f"/rest/v1/workspace_links?id=eq.{quote(link_id)}"),
            headers=self._anon_headers(access_token),
        )
        if res.status_code >= 400:
            raise SupabaseError(
                res.status_code,
                _extract_error_message(res, "Failed to delete link."),
            )

    async def list_storage_files(self, access_token: str) -> list[dict[str, Any]]:
        res = await self._client.post(
            self._url("/storage/v1/object/list/workspace-files"),
            headers=self._anon_headers(access_token),
            json={
                "prefix": "",
                "limit": 100,
                "offset": 0,
                "sortBy": {"column": "created_at", "order": "desc"},
            },
        )
        if res.status_code >= 400:
            raise SupabaseError(
                res.status_code,
                _extract_error_message(res, "Failed to list workspace files."),
            )
        items = res.json()
        return [item for item in items if item.get("name") and item.get("id")]

    async def upload_storage_file(
        self,
        access_token: str,
        object_name: str,
        content: bytes,
        content_type: str,
    ) -> dict[str, Any]:
        headers = self._anon_headers(
            access_token,
            {
                "Content-Type": content_type,
                "x-upsert": "true",
            },
        )
        res = await self._client.post(
            self._url(f"/storage/v1/object/workspace-files/{quote(object_name)}"),
            headers=headers,
            content=content,
        )
        if res.status_code >= 400:
            raise SupabaseError(
                res.status_code,
                _extract_error_message(res, "Failed to upload file."),
            )
        return res.json()

    async def download_storage_file(
        self, access_token: str, object_name: str
    ) -> tuple[bytes, str]:
        res = await self._client.get(
            self._url(f"/storage/v1/object/workspace-files/{quote(object_name)}"),
            headers=self._anon_headers(access_token),
        )
        if res.status_code >= 400:
            raise SupabaseError(
                res.status_code,
                _extract_error_message(res, "Failed to download file."),
            )
        content_type = res.headers.get("content-type", "application/octet-stream")
        return res.content, content_type

    async def delete_storage_file(self, access_token: str, object_name: str) -> None:
        res = await self._client.delete(
            self._url("/storage/v1/object/workspace-files"),
            headers=self._anon_headers(access_token),
            json={"prefixes": [object_name]},
        )
        if res.status_code >= 400:
            raise SupabaseError(
                res.status_code,
                _extract_error_message(res, "Failed to delete file."),
            )

    async def list_materials(
        self, access_token: str, lab_type: str | None = None
    ) -> list[dict[str, Any]]:
        query = "/rest/v1/lab_materials?select=*,profiles(full_name,username)&order=updated_at.desc"
        if lab_type:
            query += f"&lab_type=eq.{quote(lab_type)}"
        res = await self._client.get(
            self._url(query),
            headers=self._anon_headers(access_token),
        )
        if res.status_code >= 400:
            raise SupabaseError(
                res.status_code,
                _extract_error_message(res, "Failed to load lab materials."),
            )
        return res.json()

    async def create_material(
        self,
        access_token: str,
        payload: dict[str, Any],
    ) -> dict[str, Any]:
        res = await self._client.post(
            self._url("/rest/v1/lab_materials?select=*,profiles(full_name,username)"),
            headers=self._anon_headers(access_token, {"Prefer": "return=representation"}),
            json=payload,
        )
        if res.status_code >= 400:
            raise SupabaseError(
                res.status_code,
                _extract_error_message(res, "Failed to create material."),
            )
        return res.json()[0]

    async def update_material(
        self,
        access_token: str,
        material_id: str,
        updates: dict[str, Any],
    ) -> dict[str, Any]:
        res = await self._client.patch(
            self._url(
                f"/rest/v1/lab_materials?id=eq.{quote(material_id)}&select=*,profiles(full_name,username)"
            ),
            headers=self._anon_headers(access_token, {"Prefer": "return=representation"}),
            json=updates,
        )
        if res.status_code >= 400:
            raise SupabaseError(
                res.status_code,
                _extract_error_message(res, "Failed to update material."),
            )
        rows = res.json()
        if not rows:
            raise SupabaseError(404, "Material not found.")
        return rows[0]

    async def delete_material(self, access_token: str, material_id: str) -> None:
        res = await self._client.delete(
            self._url(f"/rest/v1/lab_materials?id=eq.{quote(material_id)}"),
            headers=self._anon_headers(access_token),
        )
        if res.status_code >= 400:
            raise SupabaseError(
                res.status_code,
                _extract_error_message(res, "Failed to delete material."),
            )

    async def list_meeting_messages(
        self, access_token: str, room_id: str = "meeting", limit: int = 60
    ) -> list[dict[str, Any]]:
        res = await self._client.get(
            self._url(
                f"/rest/v1/meeting_messages?room_id=eq.{quote(room_id)}"
                f"&select=*,profiles(full_name,username,avatar_color)&order=created_at.desc&limit={limit}"
            ),
            headers=self._anon_headers(access_token),
        )
        if res.status_code >= 400:
            raise SupabaseError(
                res.status_code,
                _extract_error_message(res, "Failed to load meeting chat."),
            )
        rows = res.json()
        rows.reverse()
        return rows

    async def insert_meeting_message(
        self, access_token: str, room_id: str, sender_id: str, content: str
    ) -> dict[str, Any]:
        res = await self._client.post(
            self._url("/rest/v1/meeting_messages?select=*,profiles(full_name,username,avatar_color)"),
            headers=self._anon_headers(access_token, {"Prefer": "return=representation"}),
            json={"room_id": room_id, "sender_id": sender_id, "content": content},
        )
        if res.status_code >= 400:
            raise SupabaseError(
                res.status_code,
                _extract_error_message(res, "Failed to send message."),
            )
        return res.json()[0]

    async def get_meeting_notes(
        self, access_token: str, room_id: str = "meeting"
    ) -> dict[str, Any]:
        res = await self._client.get(
            self._url(
                f"/rest/v1/meeting_notes?room_id=eq.{quote(room_id)}&select=*,profiles(full_name,username)"
            ),
            headers=self._anon_headers(access_token),
        )
        if res.status_code >= 400:
            raise SupabaseError(
                res.status_code,
                _extract_error_message(res, "Failed to load meeting notes."),
            )
        rows = res.json()
        if not rows:
            return {"room_id": room_id, "content": "", "updated_at": ""}
        return rows[0]

    async def upsert_meeting_notes(
        self, access_token: str, room_id: str, sender_id: str, content: str
    ) -> dict[str, Any]:
        res = await self._client.post(
            self._url(
                "/rest/v1/meeting_notes?on_conflict=room_id&select=*,profiles(full_name,username)"
            ),
            headers=self._anon_headers(
                access_token,
                {"Prefer": "resolution=merge-duplicates,return=representation"},
            ),
            json={"room_id": room_id, "sender_id": sender_id, "content": content},
        )
        if res.status_code >= 400:
            raise SupabaseError(
                res.status_code,
                _extract_error_message(res, "Failed to save meeting notes."),
            )
        return res.json()[0]

    # ------------------------------------------------------------------
    # Desk-Based Tasks (RLS-enforced)
    # ------------------------------------------------------------------
    async def list_desk_tasks(
        self, access_token: str, room_slot: str | None = None
    ) -> list[dict[str, Any]]:
        query = (
            "/rest/v1/desk_tasks?select=*,assignee:profiles!desk_tasks_assignee_id_fkey"
            "(id,full_name,username,division,avatar_color),"
            "assigner:profiles!desk_tasks_assigned_by_fkey(id,full_name,username)"
            "&order=created_at.desc"
        )
        if room_slot:
            query += f"&room_slot=eq.{quote(room_slot)}"
        res = await self._client.get(
            self._url(query),
            headers=self._anon_headers(access_token),
        )
        if res.status_code >= 400:
            raise SupabaseError(
                res.status_code,
                _extract_error_message(res, "Failed to load desk tasks."),
            )
        return res.json()

    async def create_desk_task(
        self, access_token: str, payload: dict[str, Any]
    ) -> dict[str, Any]:
        query = (
            "/rest/v1/desk_tasks?select=*,assignee:profiles!desk_tasks_assignee_id_fkey"
            "(id,full_name,username,division,avatar_color),"
            "assigner:profiles!desk_tasks_assigned_by_fkey(id,full_name,username)"
        )
        res = await self._client.post(
            self._url(query),
            headers=self._anon_headers(access_token, {"Prefer": "return=representation"}),
            json=payload,
        )
        if res.status_code >= 400:
            raise SupabaseError(
                res.status_code,
                _extract_error_message(res, "Failed to assign desk task."),
            )
        return res.json()[0]

    async def update_desk_task(
        self, access_token: str, task_id: str, updates: dict[str, Any]
    ) -> dict[str, Any]:
        query = (
            f"/rest/v1/desk_tasks?id=eq.{quote(task_id)}"
            "&select=*,assignee:profiles!desk_tasks_assignee_id_fkey"
            "(id,full_name,username,division,avatar_color),"
            "assigner:profiles!desk_tasks_assigned_by_fkey(id,full_name,username)"
        )
        res = await self._client.patch(
            self._url(query),
            headers=self._anon_headers(access_token, {"Prefer": "return=representation"}),
            json=updates,
        )
        if res.status_code >= 400:
            raise SupabaseError(
                res.status_code,
                _extract_error_message(res, "Failed to update desk task."),
            )
        rows = res.json()
        if not rows:
            raise SupabaseError(404, "Task not found or you do not have access to update it.")
        return rows[0]

    async def delete_desk_task(self, access_token: str, task_id: str) -> None:
        res = await self._client.delete(
            self._url(f"/rest/v1/desk_tasks?id=eq.{quote(task_id)}"),
            headers=self._anon_headers(access_token),
        )
        if res.status_code >= 400:
            raise SupabaseError(
                res.status_code,
                _extract_error_message(res, "Failed to delete desk task."),
            )


supabase_service = SupabaseService()
