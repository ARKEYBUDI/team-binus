import re
from pathlib import Path
from typing import Any
from urllib.parse import urlparse

from fastapi import (
    Depends,
    FastAPI,
    File,
    HTTPException,
    Query,
    Request,
    Response,
    UploadFile,
    WebSocket,
    WebSocketDisconnect,
    status,
)
from fastapi.middleware.cors import CORSMiddleware

from app.config import ALLOWED_ORIGINS, is_supabase_configured
from app.models import (
    AdminCreateUserRequest,
    AdminResetPasswordRequest,
    AdminUpdateUserRequest,
    AdminUserWithAccessOut,
    AuthSessionResponse,
    DeskTaskCreateRequest,
    DeskTaskUpdateRequest,
    HealthResponse,
    LinkCreateRequest,
    LoginRequest,
    MaterialCreateRequest,
    MaterialUpdateRequest,
    MeetingMessageCreate,
    MeetingNoteUpdate,
    PresenceResponse,
    ProfileOut,
    RefreshRequest,
    RoomBounds,
    RoomInfo,
    RoomUnlockRequest,
    RoomUnlockResponse,
)
from app.security import (
    AuthUser,
    get_current_user,
    login_rate_limiter,
    require_admin,
    room_unlock_rate_limiter,
    username_to_email,
    validate_username,
    verify_room_access_key,
)
from app.services.supabase_client import SupabaseError, supabase_service
from app.ws.manager import office_manager

MAX_UPLOAD_BYTES = 15 * 1024 * 1024
MAX_AVATAR_BYTES = 5 * 1024 * 1024
SAFE_FILENAME_RE = re.compile(r"[^A-Za-z0-9._-]+")

OFFICE_ROOMS: list[RoomInfo] = [
    RoomInfo(
        id="lobby",
        name="Central Lobby",
        subtitle="Main Concourse & Reception",
        bounds=RoomBounds(minX=-18, maxX=18, minZ=-3, maxZ=11.5),
        floorColor="#D8D5CE",
        accentColor="#529970",
    ),
    RoomInfo(
        id="meeting",
        name="Ruang Meeting",
        subtitle="Team Chat, Notes & Audio Status",
        bounds=RoomBounds(minX=-6, maxX=6, minZ=-13, maxZ=-3),
        floorColor="#C7D1C9",
        accentColor="#3F7D58",
    ),
    RoomInfo(
        id="robotik",
        name="Lab Robotik",
        subtitle="Robotics Learning Module",
        bounds=RoomBounds(minX=-18, maxX=-6, minZ=-13, maxZ=-3),
        floorColor="#C8CDD2",
        accentColor="#3F7D58",
    ),
    RoomInfo(
        id="software",
        name="Lab Software",
        subtitle="Software Learning Module",
        bounds=RoomBounds(minX=6, maxX=18, minZ=-13, maxZ=-3),
        floorColor="#C6CCD4",
        accentColor="#529970",
    ),
    RoomInfo(
        id="galeri",
        name="Ruang Galeri Tim",
        subtitle="Team Member Portrait Gallery",
        bounds=RoomBounds(minX=-18, maxX=-6, minZ=1.5, maxZ=11.5),
        floorColor="#D5CFC5",
        accentColor="#3F7D58",
    ),
    RoomInfo(
        id="dokumen",
        name="Ruang Dokumen",
        subtitle="Cloud Links & Storage Hub",
        bounds=RoomBounds(minX=6, maxX=18, minZ=1.5, maxZ=11.5),
        floorColor="#D2CBC0",
        accentColor="#529970",
    ),
    RoomInfo(
        id="admin_room",
        name="Ruang Admin",
        subtitle="Admin Office & Task Assignment",
        bounds=RoomBounds(minX=-6, maxX=6, minZ=14.5, maxZ=22.5),
        floorColor="#CBC8C0",
        accentColor="#3F7D58",
    ),
    RoomInfo(
        id="member_room_1",
        name="Ruang Member 1",
        subtitle="Private Workstation & Tasks",
        bounds=RoomBounds(minX=-18, maxX=-6, minZ=14.5, maxZ=22.5),
        floorColor="#C9D0CC",
        accentColor="#529970",
    ),
    RoomInfo(
        id="member_room_2",
        name="Ruang Member 2",
        subtitle="Private Workstation & Tasks",
        bounds=RoomBounds(minX=6, maxX=18, minZ=14.5, maxZ=22.5),
        floorColor="#C9CDD3",
        accentColor="#529970",
    ),
]


def _validate_http_url(raw_url: str | None) -> str | None:
    if raw_url is None:
        return None
    cleaned = raw_url.strip()
    if not cleaned:
        return None
    parsed = urlparse(cleaned)
    if parsed.scheme not in {"http", "https"} or not parsed.netloc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="URL must start with http:// or https://.",
        )
    return cleaned


def _sanitize_filename(filename: str | None) -> str:
    base = Path(filename or "file").name
    cleaned = SAFE_FILENAME_RE.sub("_", base).strip("._")
    return cleaned or "document.bin"


def _to_profile_out(row: dict[str, Any]) -> ProfileOut:
    return ProfileOut(
        id=row["id"],
        username=row["username"],
        full_name=row["full_name"],
        role=row["role"],
        division=row["division"],
        avatar_url=row.get("avatar_url"),
        avatar_color=row.get("avatar_color", "#3F7D58"),
        room_slot=row.get("room_slot"),
        room_access_enabled=bool(row.get("room_access_enabled", True)),
        is_active=bool(row.get("is_active", True)),
    )


def _to_admin_user_out(row: dict[str, Any], access_key: str | None = None) -> AdminUserWithAccessOut:
    return AdminUserWithAccessOut(
        id=row["id"],
        username=row["username"],
        full_name=row["full_name"],
        role=row["role"],
        division=row["division"],
        avatar_url=row.get("avatar_url"),
        avatar_color=row.get("avatar_color", "#3F7D58"),
        room_slot=row.get("room_slot"),
        room_access_enabled=bool(row.get("room_access_enabled", True)),
        is_active=bool(row.get("is_active", True)),
        room_access_key=access_key if access_key is not None else row.get("room_access_key"),
    )


app = FastAPI(
    title="3D Virtual Office API",
    version="0.3.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)


# ----------------------------------------------------------------------
# Health & Spatial Metadata
# ----------------------------------------------------------------------
@app.get("/api/health", response_model=HealthResponse)
async def health_check() -> HealthResponse:
    return HealthResponse(
        status="ok",
        service="virtual-office-backend",
        phase=4,
        supabase_configured=is_supabase_configured(),
    )


@app.get("/api/rooms", response_model=list[RoomInfo])
async def list_rooms() -> list[RoomInfo]:
    return OFFICE_ROOMS


@app.get("/api/presence", response_model=PresenceResponse)
async def get_presence(user: AuthUser = Depends(get_current_user)) -> PresenceResponse:
    _ = user
    return PresenceResponse(**office_manager.get_presence_snapshot())


# ----------------------------------------------------------------------
# Authentication (Admin-Provisioned Only — Zero Public Signup)
# ----------------------------------------------------------------------
@app.post("/api/auth/login", response_model=AuthSessionResponse)
async def login(request: Request, body: LoginRequest) -> AuthSessionResponse:
    client_ip = request.client.host if request.client else "unknown"
    username = validate_username(body.username)

    allowed_ip, retry_ip = login_rate_limiter.check(f"ip:{client_ip}")
    allowed_user, retry_user = login_rate_limiter.check(f"user:{username}")
    if not allowed_ip or not allowed_user:
        retry_after = max(retry_ip, retry_user)
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=f"Too many login attempts. Try again in {retry_after}s.",
            headers={"Retry-After": str(retry_after)},
        )

    if not is_supabase_configured():
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Supabase environment variables are not configured on the backend.",
        )

    email = username_to_email(username)
    try:
        token_data = await supabase_service.sign_in_with_password(email, body.password)
        access_token = token_data["access_token"]
        refresh_token = token_data["refresh_token"]
        expires_in = int(token_data.get("expires_in", 3600))
        auth_user = await supabase_service.verify_token_and_load_profile(access_token)
    except SupabaseError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.detail) from exc

    return AuthSessionResponse(
        access_token=access_token,
        refresh_token=refresh_token,
        expires_in=expires_in,
        profile=ProfileOut(
            id=auth_user.id,
            username=auth_user.username,
            full_name=auth_user.full_name,
            role=auth_user.role,  # type: ignore[arg-type]
            division=auth_user.division,
            avatar_url=auth_user.avatar_url,
            avatar_color=auth_user.avatar_color,
            room_slot=auth_user.room_slot,  # type: ignore[arg-type]
            room_access_enabled=auth_user.room_access_enabled,
            is_active=auth_user.is_active,
        ),
    )
@app.post("/api/auth/refresh", response_model=AuthSessionResponse)
async def refresh_session(body: RefreshRequest) -> AuthSessionResponse:
    if not is_supabase_configured():
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Supabase environment variables are not configured.",
        )
    try:
        token_data = await supabase_service.refresh_session(body.refresh_token)
        access_token = token_data["access_token"]
        refresh_token = token_data["refresh_token"]
        expires_in = int(token_data.get("expires_in", 3600))
        auth_user = await supabase_service.verify_token_and_load_profile(access_token)
    except SupabaseError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.detail) from exc

    return AuthSessionResponse(
        access_token=access_token,
        refresh_token=refresh_token,
        expires_in=expires_in,
        profile=ProfileOut(
            id=auth_user.id,
            username=auth_user.username,
            full_name=auth_user.full_name,
            role=auth_user.role,  # type: ignore[arg-type]
            division=auth_user.division,
            avatar_url=auth_user.avatar_url,
            avatar_color=auth_user.avatar_color,
            room_slot=auth_user.room_slot,  # type: ignore[arg-type]
            room_access_enabled=auth_user.room_access_enabled,
            is_active=auth_user.is_active,
        ),
    )


@app.get("/api/auth/me", response_model=ProfileOut)
async def get_me(user: AuthUser = Depends(get_current_user)) -> ProfileOut:
    return ProfileOut(
        id=user.id,
        username=user.username,
        full_name=user.full_name,
        role=user.role,  # type: ignore[arg-type]
        division=user.division,
        avatar_url=user.avatar_url,
        avatar_color=user.avatar_color,
        room_slot=user.room_slot,  # type: ignore[arg-type]
        room_access_enabled=user.room_access_enabled,
        is_active=user.is_active,
    )


@app.post("/api/rooms/unlock", response_model=RoomUnlockResponse)
async def unlock_private_room(
    body: RoomUnlockRequest,
    user: AuthUser = Depends(get_current_user),
) -> RoomUnlockResponse:
    allowed, retry_after = room_unlock_rate_limiter.check(f"unlock:{user.id}")
    if not allowed:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=f"Terlalu banyak percobaan kunci. Coba lagi dalam {retry_after}s.",
            headers={"Retry-After": str(retry_after)},
        )

    if user.role == "admin":
        return RoomUnlockResponse(room_slot=body.room_slot, unlocked=True)

    if body.room_slot == "admin_room":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Ruang Admin hanya dapat diakses oleh administrator.",
        )
    if not user.room_access_enabled:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Izin akses ruangan Anda sedang dinonaktifkan oleh admin.",
        )
    if user.room_slot != body.room_slot:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Anda tidak memiliki izin akses untuk ruangan ini.",
        )

    try:
        grant = await supabase_service.get_access_grant_by_user(user.id)
    except SupabaseError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.detail) from exc

    if (
        not grant
        or not grant.get("is_enabled", True)
        or grant.get("room_slot") != body.room_slot
    ):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Kunci atau izin akses ruangan belum aktif. Hubungi admin.",
        )

    if not verify_room_access_key(body.access_key, str(grant.get("access_key", ""))):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Kunci akses ruangan tidak valid.",
        )

    return RoomUnlockResponse(room_slot=body.room_slot, unlocked=True)


# ----------------------------------------------------------------------
# Admin-Only User Provisioning (/api/admin/users)
# ----------------------------------------------------------------------
@app.get("/api/admin/users", response_model=list[AdminUserWithAccessOut])
async def admin_list_users(admin: AuthUser = Depends(require_admin)) -> list[AdminUserWithAccessOut]:
    _ = admin
    try:
        rows = await supabase_service.admin_list_users()
        grants = await supabase_service.admin_list_access_grants()
        grant_map = {g["user_id"]: g.get("access_key") for g in grants}
        return [_to_admin_user_out(row, grant_map.get(row["id"])) for row in rows]
    except SupabaseError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.detail) from exc


@app.post("/api/admin/users", response_model=AdminUserWithAccessOut, status_code=status.HTTP_201_CREATED)
async def admin_create_user(
    body: AdminCreateUserRequest,
    admin: AuthUser = Depends(require_admin),
) -> AdminUserWithAccessOut:
    username = validate_username(body.username)
    email = username_to_email(username)
    try:
        created = await supabase_service.admin_create_user(
            email=email,
            username=username,
            password=body.password,
            full_name=body.full_name.strip(),
            role=body.role,
            division=body.division.strip(),
            avatar_color=body.avatar_color,
            room_slot=body.room_slot,
            room_access_enabled=body.room_access_enabled,
            room_access_key=body.room_access_key,
            updated_by=admin.id,
        )
        await office_manager.broadcast({"type": "gallery_updated"})
        await office_manager.broadcast(
            {
                "type": "room_access_updated",
                "payload": {"userId": created["id"], "roomSlot": created.get("room_slot")},
            }
        )
        return _to_admin_user_out(created, created.get("room_access_key"))
    except SupabaseError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.detail) from exc


@app.patch("/api/admin/users/{user_id}", response_model=AdminUserWithAccessOut)
async def admin_update_user(
    user_id: str,
    body: AdminUpdateUserRequest,
    admin: AuthUser = Depends(require_admin),
) -> AdminUserWithAccessOut:
    updates = body.model_dump(exclude_unset=True)
    if not updates:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="No fields provided for update.",
        )
    if user_id == admin.id and updates.get("is_active") is False:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Admins cannot deactivate their own account.",
        )

    try:
        updated = await supabase_service.admin_update_user(
            user_id, updates, updated_by=admin.id
        )
        if updates.get("is_active") is False:
            await office_manager.kick_user(user_id)
        await office_manager.broadcast({"type": "gallery_updated"})
        await office_manager.broadcast(
            {
                "type": "room_access_updated",
                "payload": {"userId": user_id, "roomSlot": updated.get("room_slot")},
            }
        )
        return _to_admin_user_out(updated, updated.get("room_access_key"))
    except SupabaseError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.detail) from exc


@app.post("/api/admin/users/{user_id}/reset-password")
async def admin_reset_password(
    user_id: str,
    body: AdminResetPasswordRequest,
    admin: AuthUser = Depends(require_admin),
) -> dict[str, str]:
    _ = admin
    try:
        await supabase_service.admin_reset_password(user_id, body.password)
        return {"status": "password_updated"}
    except SupabaseError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.detail) from exc


@app.post("/api/admin/users/{user_id}/avatar", response_model=ProfileOut)
async def admin_upload_user_avatar(
    user_id: str,
    file: UploadFile = File(...),
    admin: AuthUser = Depends(require_admin),
) -> ProfileOut:
    _ = admin
    content_type = file.content_type or "image/png"
    ext_map = {
        "image/png": "png",
        "image/jpeg": "jpg",
        "image/webp": "webp",
    }
    if content_type not in ext_map:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="Only PNG, JPEG, or WEBP avatar images are supported.",
        )

    content = await file.read()
    if len(content) > MAX_AVATAR_BYTES:
        raise HTTPException(
            status_code=getattr(status, "HTTP_413_CONTENT_TOO_LARGE", 413),
            detail="Avatar image must be 5MB or smaller.",
        )

    try:
        updated = await supabase_service.admin_upload_avatar(
            user_id=user_id,
            ext=ext_map[content_type],
            content=content,
            content_type=content_type,
        )
        await office_manager.broadcast({"type": "gallery_updated"})
        return _to_profile_out(updated)
    except SupabaseError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.detail) from exc


# ----------------------------------------------------------------------
# Ruang Galeri Tim (Team Portrait Gallery)
# ----------------------------------------------------------------------
@app.get("/api/gallery/profiles", response_model=list[ProfileOut])
async def get_gallery_profiles(user: AuthUser = Depends(get_current_user)) -> list[ProfileOut]:
    try:
        rows = await supabase_service.list_active_profiles(user.access_token)
        return [_to_profile_out(row) for row in rows]
    except SupabaseError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.detail) from exc


# ----------------------------------------------------------------------
# Ruang Dokumen (Cloud Resource Links & Supabase Storage Files)
# ----------------------------------------------------------------------
@app.get("/api/links")
async def get_links(
    provider: str | None = Query(default=None),
    search: str | None = Query(default=None),
    user: AuthUser = Depends(get_current_user),
) -> list[dict[str, Any]]:
    try:
        return await supabase_service.list_links(user.access_token, provider=provider, search=search)
    except SupabaseError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.detail) from exc


@app.post("/api/links", status_code=status.HTTP_201_CREATED)
async def create_link(
    body: LinkCreateRequest,
    user: AuthUser = Depends(get_current_user),
) -> dict[str, Any]:
    validated_url = _validate_http_url(body.url)
    assert validated_url is not None
    try:
        return await supabase_service.create_link(
            access_token=user.access_token,
            title=body.title.strip(),
            url=validated_url,
            provider=body.provider,
            category=body.category.strip(),
            uploaded_by=user.id,
        )
    except SupabaseError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.detail) from exc


@app.delete("/api/links/{link_id}")
async def delete_link(
    link_id: str,
    user: AuthUser = Depends(get_current_user),
) -> dict[str, str]:
    try:
        await supabase_service.delete_link(user.access_token, link_id)
        return {"status": "deleted"}
    except SupabaseError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.detail) from exc


@app.get("/api/files")
async def list_files(user: AuthUser = Depends(get_current_user)) -> list[dict[str, Any]]:
    try:
        return await supabase_service.list_storage_files(user.access_token)
    except SupabaseError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.detail) from exc


@app.post("/api/files/upload", status_code=status.HTTP_201_CREATED)
async def upload_file(
    file: UploadFile = File(...),
    user: AuthUser = Depends(get_current_user),
) -> dict[str, Any]:
    content = await file.read()
    if len(content) > MAX_UPLOAD_BYTES:
        raise HTTPException(
            status_code=getattr(status, "HTTP_413_CONTENT_TOO_LARGE", 413),
            detail="File size exceeds 15MB limit.",
        )

    safe_name = _sanitize_filename(file.filename)
    content_type = file.content_type or "application/octet-stream"
    try:
        return await supabase_service.upload_storage_file(
            access_token=user.access_token,
            object_name=safe_name,
            content=content,
            content_type=content_type,
        )
    except SupabaseError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.detail) from exc


@app.get("/api/files/download/{file_path:path}")
async def download_file(
    file_path: str,
    user: AuthUser = Depends(get_current_user),
) -> Response:
    safe_name = _sanitize_filename(file_path)
    try:
        data, content_type = await supabase_service.download_storage_file(
            user.access_token, safe_name
        )
        return Response(
            content=data,
            media_type=content_type,
            headers={"Content-Disposition": f'attachment; filename="{safe_name}"'},
        )
    except SupabaseError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.detail) from exc


@app.delete("/api/files/{file_path:path}")
async def remove_file(
    file_path: str,
    user: AuthUser = Depends(get_current_user),
) -> dict[str, str]:
    safe_name = _sanitize_filename(file_path)
    try:
        await supabase_service.delete_storage_file(user.access_token, safe_name)
        return {"status": "deleted"}
    except SupabaseError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.detail) from exc


# ----------------------------------------------------------------------
# Lab Robotik & Lab Software Learning Modules
# ----------------------------------------------------------------------
@app.get("/api/materials")
async def list_materials(
    lab_type: str | None = Query(default=None),
    user: AuthUser = Depends(get_current_user),
) -> list[dict[str, Any]]:
    if lab_type is not None and lab_type not in {"robotik", "software"}:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="lab_type must be 'robotik' or 'software'.",
        )
    try:
        return await supabase_service.list_materials(user.access_token, lab_type=lab_type)
    except SupabaseError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.detail) from exc


@app.post("/api/materials", status_code=status.HTTP_201_CREATED)
async def create_material(
    body: MaterialCreateRequest,
    admin: AuthUser = Depends(require_admin),
) -> dict[str, Any]:
    resource_url = _validate_http_url(body.resource_url)
    try:
        return await supabase_service.create_material(
            admin.access_token,
            {
                "lab_type": body.lab_type,
                "title": body.title.strip(),
                "description": body.description.strip(),
                "content_markdown": body.content_markdown,
                "resource_url": resource_url,
                "difficulty": body.difficulty,
                "created_by": admin.id,
            },
        )
    except SupabaseError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.detail) from exc


@app.patch("/api/materials/{material_id}")
async def update_material(
    material_id: str,
    body: MaterialUpdateRequest,
    admin: AuthUser = Depends(require_admin),
) -> dict[str, Any]:
    updates = body.model_dump(exclude_none=True)
    if "resource_url" in updates:
        updates["resource_url"] = _validate_http_url(updates["resource_url"])
    if not updates:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="No material fields provided.",
        )
    try:
        return await supabase_service.update_material(admin.access_token, material_id, updates)
    except SupabaseError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.detail) from exc


@app.delete("/api/materials/{material_id}")
async def delete_material(
    material_id: str,
    admin: AuthUser = Depends(require_admin),
) -> dict[str, str]:
    try:
        await supabase_service.delete_material(admin.access_token, material_id)
        return {"status": "deleted"}
    except SupabaseError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.detail) from exc


# ----------------------------------------------------------------------
# Ruang Meeting Persistence (Chat & Notes)
# ----------------------------------------------------------------------
@app.get("/api/meeting/messages")
async def get_meeting_messages(user: AuthUser = Depends(get_current_user)) -> list[dict[str, Any]]:
    try:
        return await supabase_service.list_meeting_messages(user.access_token, room_id="meeting")
    except SupabaseError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.detail) from exc


@app.post("/api/meeting/messages", status_code=status.HTTP_201_CREATED)
async def post_meeting_message(
    body: MeetingMessageCreate,
    user: AuthUser = Depends(get_current_user),
) -> dict[str, Any]:
    try:
        saved = await supabase_service.insert_meeting_message(
            user.access_token,
            room_id="meeting",
            sender_id=user.id,
            content=body.content.strip(),
        )
        await office_manager.broadcast(
            {"type": "meeting_chat_message", "payload": {"message": saved}},
            room_id="meeting",
        )
        return saved
    except SupabaseError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.detail) from exc


@app.get("/api/meeting/notes")
async def get_meeting_notes(user: AuthUser = Depends(get_current_user)) -> dict[str, Any]:
    try:
        return await supabase_service.get_meeting_notes(user.access_token, room_id="meeting")
    except SupabaseError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.detail) from exc


@app.put("/api/meeting/notes")
async def update_meeting_notes(
    body: MeetingNoteUpdate,
    user: AuthUser = Depends(get_current_user),
) -> dict[str, Any]:
    try:
        saved = await supabase_service.upsert_meeting_notes(
            user.access_token,
            room_id="meeting",
            sender_id=user.id,
            content=body.content,
        )
        await office_manager.broadcast(
            {"type": "meeting_notes_updated", "payload": {"notes": saved}},
            room_id="meeting",
        )
        return saved
    except SupabaseError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.detail) from exc


# ----------------------------------------------------------------------
# Workspace Wing Desk Tasks (/api/tasks)
# ----------------------------------------------------------------------
@app.get("/api/tasks")
async def list_desk_tasks(
    room_slot: str | None = Query(default=None),
    user: AuthUser = Depends(get_current_user),
) -> list[dict[str, Any]]:
    if room_slot is not None and room_slot not in {"member_room_1", "member_room_2"}:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="room_slot must be 'member_room_1' or 'member_room_2'.",
        )
    if user.role != "admin":
        if not user.room_access_enabled or user.room_slot not in {"member_room_1", "member_room_2"}:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Izin akses ruang kerja dan tugas Anda sedang dinonaktifkan oleh admin.",
            )
        if room_slot is not None and room_slot != user.room_slot:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Anda hanya dapat mengakses tugas di ruangan Anda sendiri.",
            )
    try:
        return await supabase_service.list_desk_tasks(user.access_token, room_slot=room_slot)
    except SupabaseError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.detail) from exc


@app.post("/api/tasks", status_code=status.HTTP_201_CREATED)
async def create_desk_task(
    body: DeskTaskCreateRequest,
    admin: AuthUser = Depends(require_admin),
) -> dict[str, Any]:
    try:
        assignee = await supabase_service.get_profile_by_id(body.assignee_id)
        if assignee is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Assignee profile not found.",
            )
        created = await supabase_service.create_desk_task(
            admin.access_token,
            {
                "assignee_id": body.assignee_id,
                "assigned_by": admin.id,
                "room_slot": body.room_slot,
                "title": body.title.strip(),
                "description": body.description.strip(),
                "priority": body.priority,
                "due_date": body.due_date.strip() if body.due_date else None,
            },
        )
        await office_manager.broadcast({"type": "tasks_updated"})
        return created
    except SupabaseError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.detail) from exc


@app.patch("/api/tasks/{task_id}")
async def update_desk_task(
    task_id: str,
    body: DeskTaskUpdateRequest,
    user: AuthUser = Depends(get_current_user),
) -> dict[str, Any]:
    raw_updates = body.model_dump(exclude_unset=True)
    if not raw_updates:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="No task fields provided for update.",
        )

    if user.role != "admin":
        if not user.room_access_enabled or user.room_slot not in {"member_room_1", "member_room_2"}:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Izin akses ruang kerja Anda dinonaktifkan. Tugas tidak dapat diperbarui.",
            )
        forbidden_fields = set(raw_updates.keys()) - {"status", "member_note"}
        if forbidden_fields:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Members may only update task status and member_note.",
            )

    try:
        updated = await supabase_service.update_desk_task(
            user.access_token, task_id, raw_updates
        )
        await office_manager.broadcast({"type": "tasks_updated"})
        return updated
    except SupabaseError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.detail) from exc


@app.delete("/api/tasks/{task_id}")
async def delete_desk_task(
    task_id: str,
    admin: AuthUser = Depends(require_admin),
) -> dict[str, str]:
    try:
        await supabase_service.delete_desk_task(admin.access_token, task_id)
        await office_manager.broadcast({"type": "tasks_updated"})
        return {"status": "deleted"}
    except SupabaseError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.detail) from exc


# ----------------------------------------------------------------------
# Hardened WebSocket Endpoint (/ws)
# ----------------------------------------------------------------------
@app.websocket("/ws")
async def office_websocket(websocket: WebSocket) -> None:
    raw_protocols = websocket.headers.get("sec-websocket-protocol", "")
    protocols = [p.strip() for p in raw_protocols.split(",") if p.strip()]
    negotiated_subprotocol = "office.v1" if "office.v1" in protocols else None

    token = ""
    for proto in protocols:
        if proto.startswith("jwt.") and len(proto) > 4:
            token = proto[4:].strip()
            break
    if not token:
        token = websocket.query_params.get("token", "").strip()

    if not token or not is_supabase_configured():
        await websocket.accept(subprotocol=negotiated_subprotocol)
        await websocket.close(code=4001, reason="Unauthorized")
        return

    try:
        auth_user = await supabase_service.verify_token_and_load_profile(token)
    except Exception:
        await websocket.accept(subprotocol=negotiated_subprotocol)
        await websocket.close(code=4001, reason="Unauthorized")
        return

    client_id = await office_manager.connect_authenticated(
        websocket, auth_user, subprotocol=negotiated_subprotocol
    )
    try:
        while True:
            try:
                raw = await websocket.receive_json()
            except ValueError:
                await office_manager.send_personal(
                    client_id,
                    {"type": "error", "payload": {"message": "Invalid JSON payload"}},
                )
                continue

            if not isinstance(raw, dict):
                await office_manager.send_personal(
                    client_id,
                    {"type": "error", "payload": {"message": "Message must be a JSON object"}},
                )
                continue

            msg_type = raw.get("type")
            payload = raw.get("payload")
            safe_payload = payload if isinstance(payload, dict) else {}

            if msg_type == "move":
                await office_manager.move_player(client_id, safe_payload)
            elif msg_type == "voice_status":
                await office_manager.update_voice_status(
                    client_id, bool(safe_payload.get("isMuted", True))
                )
            elif msg_type in {"webrtc_offer", "webrtc_answer", "webrtc_ice"}:
                target_id = str(safe_payload.get("targetId", "")).strip()
                await office_manager.relay_webrtc_signal(
                    client_id, target_id, msg_type, safe_payload.get("data")
                )
            elif msg_type == "meeting_chat":
                player = office_manager.players.get(client_id)
                text = str(safe_payload.get("content", "")).strip()[:1000]
                if player and player.get("roomId") == "meeting" and text:
                    try:
                        saved = await supabase_service.insert_meeting_message(
                            auth_user.access_token,
                            room_id="meeting",
                            sender_id=auth_user.id,
                            content=text,
                        )
                        await office_manager.broadcast(
                            {"type": "meeting_chat_message", "payload": {"message": saved}},
                            room_id="meeting",
                        )
                    except SupabaseError as exc:
                        await office_manager.send_personal(
                            client_id,
                            {"type": "error", "payload": {"message": exc.detail}},
                        )
            elif msg_type == "meeting_notes_update":
                player = office_manager.players.get(client_id)
                content = str(safe_payload.get("content", ""))[:10000]
                if player and player.get("roomId") == "meeting":
                    await office_manager.broadcast(
                        {
                            "type": "meeting_notes_updated",
                            "payload": {
                                "notes": {
                                    "room_id": "meeting",
                                    "content": content,
                                    "profiles": {
                                        "full_name": auth_user.full_name,
                                        "username": auth_user.username,
                                    },
                                }
                            },
                        },
                        exclude_id=client_id,
                        room_id="meeting",
                    )
            elif msg_type == "ping":
                await office_manager.send_personal(client_id, {"type": "pong"})
            else:
                await office_manager.send_personal(
                    client_id,
                    {"type": "error", "payload": {"message": f"Unknown message type: {msg_type}"}},
                )
    except WebSocketDisconnect:
        pass
    finally:
        await office_manager.disconnect(client_id)
