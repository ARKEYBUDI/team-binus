from typing import Literal
from pydantic import BaseModel, Field

RoomSlot = Literal["admin_room", "member_room_1", "member_room_2"]
MemberRoomSlot = Literal["member_room_1", "member_room_2"]
TaskPriority = Literal["low", "medium", "high"]
TaskStatus = Literal["todo", "in_progress", "review", "done"]


class HealthResponse(BaseModel):
    status: str
    service: str
    phase: int
    supabase_configured: bool


class RoomBounds(BaseModel):
    minX: float
    maxX: float
    minZ: float
    maxZ: float


class RoomInfo(BaseModel):
    id: str
    name: str
    subtitle: str
    bounds: RoomBounds
    floorColor: str
    accentColor: str


class Position3D(BaseModel):
    x: float
    y: float
    z: float


class PlayerState(BaseModel):
    id: str
    userId: str
    username: str
    name: str
    color: str
    role: str
    division: str
    avatarUrl: str | None = None
    position: Position3D
    rotationY: float
    roomId: str
    isMoving: bool
    isMuted: bool = True


class PresenceResponse(BaseModel):
    total: int
    rooms: dict[str, int]
    players: list[PlayerState]


class LoginRequest(BaseModel):
    username: str = Field(min_length=3, max_length=24)
    password: str = Field(min_length=6, max_length=128)


class RefreshRequest(BaseModel):
    refresh_token: str = Field(min_length=10)


class ProfileOut(BaseModel):
    id: str
    username: str
    full_name: str
    role: Literal["admin", "member"]
    division: str
    avatar_url: str | None = None
    avatar_color: str
    room_slot: RoomSlot | None = None
    room_access_enabled: bool = True
    is_active: bool


class AdminUserWithAccessOut(ProfileOut):
    room_access_key: str | None = None


class RoomUnlockRequest(BaseModel):
    room_slot: RoomSlot
    access_key: str = Field(min_length=1, max_length=64)


class RoomUnlockResponse(BaseModel):
    room_slot: RoomSlot
    unlocked: bool = True


class AuthSessionResponse(BaseModel):
    access_token: str
    refresh_token: str
    expires_in: int
    profile: ProfileOut


class AdminCreateUserRequest(BaseModel):
    username: str = Field(min_length=3, max_length=24)
    password: str = Field(min_length=6, max_length=128)
    full_name: str = Field(min_length=2, max_length=64)
    role: Literal["admin", "member"] = "member"
    division: str = Field(default="General", min_length=2, max_length=48)
    avatar_color: str = Field(default="#3F7D58", pattern=r"^#[0-9A-Fa-f]{6}$")
    room_slot: RoomSlot | None = None
    room_access_enabled: bool | None = None
    room_access_key: str | None = Field(default=None, min_length=4, max_length=48)


class AdminUpdateUserRequest(BaseModel):
    full_name: str | None = Field(default=None, min_length=2, max_length=64)
    role: Literal["admin", "member"] | None = None
    division: str | None = Field(default=None, min_length=2, max_length=48)
    avatar_color: str | None = Field(default=None, pattern=r"^#[0-9A-Fa-f]{6}$")
    room_slot: RoomSlot | None = None
    room_access_enabled: bool | None = None
    room_access_key: str | None = Field(default=None, min_length=4, max_length=48)
    is_active: bool | None = None


class AdminResetPasswordRequest(BaseModel):
    password: str = Field(min_length=6, max_length=128)


class LinkCreateRequest(BaseModel):
    title: str = Field(min_length=2, max_length=120)
    url: str = Field(min_length=8, max_length=512)
    provider: Literal["github", "gdrive", "notion", "other"] = "other"
    category: str = Field(default="General", min_length=2, max_length=40)


class MaterialCreateRequest(BaseModel):
    lab_type: Literal["robotik", "software"]
    title: str = Field(min_length=2, max_length=140)
    description: str = Field(default="", max_length=500)
    content_markdown: str = Field(default="", max_length=12000)
    resource_url: str | None = Field(default=None, max_length=512)
    difficulty: Literal["Beginner", "Intermediate", "Advanced"] = "Beginner"


class MaterialUpdateRequest(BaseModel):
    title: str | None = Field(default=None, min_length=2, max_length=140)
    description: str | None = Field(default=None, max_length=500)
    content_markdown: str | None = Field(default=None, max_length=12000)
    resource_url: str | None = Field(default=None, max_length=512)
    difficulty: Literal["Beginner", "Intermediate", "Advanced"] | None = None


class MeetingMessageCreate(BaseModel):
    content: str = Field(min_length=1, max_length=1000)


class MeetingNoteUpdate(BaseModel):
    content: str = Field(max_length=10000)


class DeskTaskCreateRequest(BaseModel):
    assignee_id: str = Field(min_length=10, max_length=64)
    room_slot: MemberRoomSlot
    title: str = Field(min_length=2, max_length=140)
    description: str = Field(default="", max_length=2000)
    priority: TaskPriority = "medium"
    due_date: str | None = Field(default=None, max_length=64)


class DeskTaskUpdateRequest(BaseModel):
    assignee_id: str | None = Field(default=None, min_length=10, max_length=64)
    room_slot: MemberRoomSlot | None = None
    title: str | None = Field(default=None, min_length=2, max_length=140)
    description: str | None = Field(default=None, max_length=2000)
    priority: TaskPriority | None = None
    status: TaskStatus | None = None
    due_date: str | None = Field(default=None, max_length=64)
    member_note: str | None = Field(default=None, max_length=2000)
