from dataclasses import dataclass
import hmac
import re
import secrets
import time
from collections import defaultdict, deque

from fastapi import Depends, Header, HTTPException, status

from app.config import SYNTHETIC_EMAIL_DOMAIN, is_supabase_configured

USERNAME_RE = re.compile(r"^[a-z0-9._-]{3,24}$")


def normalize_username(raw: str) -> str:
    return raw.strip().lower()


def validate_username(raw: str) -> str:
    cleaned = normalize_username(raw)
    if not USERNAME_RE.match(cleaned):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="Username must be 3-24 characters (lowercase letters, digits, ., _, -).",
        )
    return cleaned


def username_to_email(username: str) -> str:
    cleaned = normalize_username(username)
    return f"{cleaned}@{SYNTHETIC_EMAIL_DOMAIN}"


@dataclass(slots=True)
class AuthUser:
    id: str
    username: str
    full_name: str
    role: str
    division: str
    avatar_url: str | None
    avatar_color: str
    room_slot: str | None
    is_active: bool
    access_token: str
    room_access_enabled: bool = True


class LoginRateLimiter:
    """In-memory sliding window rate limiter for login attempts."""

    def __init__(self, max_attempts: int = 8, window_seconds: int = 60) -> None:
        self.max_attempts = max_attempts
        self.window_seconds = window_seconds
        self._attempts: dict[str, deque[float]] = defaultdict(deque)

    def check(self, key: str) -> tuple[bool, int]:
        now = time.monotonic()
        bucket = self._attempts[key]
        cutoff = now - self.window_seconds
        while bucket and bucket[0] <= cutoff:
            bucket.popleft()
        if len(bucket) >= self.max_attempts:
            retry_after = max(1, int(self.window_seconds - (now - bucket[0])))
            return False, retry_after
        bucket.append(now)
        return True, 0


login_rate_limiter = LoginRateLimiter(max_attempts=8, window_seconds=60)
room_unlock_rate_limiter = LoginRateLimiter(max_attempts=10, window_seconds=60)


def generate_room_access_key(room_slot: str) -> str:
    prefix = "RM1" if room_slot == "member_room_1" else "RM2" if room_slot == "member_room_2" else "ADM"
    return f"{prefix}-{secrets.token_hex(4).upper()}"


def verify_room_access_key(provided: str, expected: str) -> bool:
    return hmac.compare_digest(provided.strip().upper(), expected.strip().upper())


def extract_bearer_token(authorization: str | None) -> str:
    if not authorization:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing Authorization header.",
        )
    parts = authorization.split(" ", 1)
    if len(parts) != 2 or parts[0].lower() != "bearer" or not parts[1].strip():
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid Authorization header format.",
        )
    return parts[1].strip()


async def get_current_user(
    authorization: str | None = Header(default=None),
) -> AuthUser:
    if not is_supabase_configured():
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Supabase backend environment is not configured.",
        )

    from app.services.supabase_client import SupabaseError, supabase_service

    token = extract_bearer_token(authorization)
    try:
        return await supabase_service.verify_token_and_load_profile(token)
    except SupabaseError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.detail) from exc


async def require_admin(user: AuthUser = Depends(get_current_user)) -> AuthUser:
    if user.role != "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Administrator role required.",
        )
    return user
