import asyncio
import getpass
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.config import is_supabase_configured  # noqa: E402
from app.security import username_to_email, validate_username  # noqa: E402
from app.services.supabase_client import SupabaseError, supabase_service  # noqa: E402


async def main() -> None:
    if not is_supabase_configured():
        print(
            "Error: Configure SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, and SUPABASE_SECRET_KEY in backend/.env first."
        )
        sys.exit(1)

    raw_username = input("Admin username (lowercase, e.g. admin): ")
    username = validate_username(raw_username)
    full_name = input("Full name (e.g. Studio Admin): ").strip() or "Studio Admin"
    division = input("Division (e.g. Core Engineering): ").strip() or "Core Engineering"
    password = getpass.getpass("Password (min 6 chars): ")
    if len(password) < 6:
        print("Error: Password must be at least 6 characters.")
        sys.exit(1)

    email = username_to_email(username)
    try:
        profile = await supabase_service.admin_create_user(
            email=email,
            username=username,
            password=password,
            full_name=full_name,
            role="admin",
            division=division,
            avatar_color="#3F7D58",
        )
        print(f"Created admin account: {profile['username']} (id={profile['id']})")
    except SupabaseError as exc:
        print(f"Failed to create admin: {exc.detail}")
        sys.exit(1)


if __name__ == "__main__":
    asyncio.run(main())
