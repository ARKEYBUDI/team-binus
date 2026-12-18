import os
from pathlib import Path
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")

SUPABASE_URL = os.getenv("SUPABASE_URL", "").strip().rstrip("/")
SUPABASE_PUBLISHABLE_KEY = (
    os.getenv("SUPABASE_PUBLISHABLE_KEY") or os.getenv("SUPABASE_ANON_KEY", "")
).strip()
SUPABASE_SECRET_KEY = (
    os.getenv("SUPABASE_SECRET_KEY") or os.getenv("SUPABASE_SERVICE_ROLE_KEY", "")
).strip()
SUPABASE_JWKS_URL = os.getenv(
    "SUPABASE_JWKS_URL",
    f"{SUPABASE_URL}/auth/v1/.well-known/jwks.json" if SUPABASE_URL else "",
).strip()

# Legacy aliases kept for compatibility
SUPABASE_ANON_KEY = SUPABASE_PUBLISHABLE_KEY
SUPABASE_SERVICE_ROLE_KEY = SUPABASE_SECRET_KEY

_raw_origins = os.getenv("FRONTEND_ORIGIN", "http://localhost:5173")
ALLOWED_ORIGINS = [
    origin.strip().rstrip("/")
    for origin in _raw_origins.split(",")
    if origin.strip()
] or ["http://localhost:5173"]
FRONTEND_ORIGIN = ALLOWED_ORIGINS[0]
SYNTHETIC_EMAIL_DOMAIN = os.getenv("SYNTHETIC_EMAIL_DOMAIN", "team.local").strip()


def is_supabase_configured() -> bool:
    return bool(
        SUPABASE_URL
        and SUPABASE_PUBLISHABLE_KEY
        and SUPABASE_SECRET_KEY
        and not SUPABASE_SECRET_KEY.startswith("sb_publishable_")
        and "your-project-ref" not in SUPABASE_URL
        and "your-supabase" not in SUPABASE_PUBLISHABLE_KEY
        and "your-supabase" not in SUPABASE_SECRET_KEY
    )
