import sqlite3

from app.config import DB_PATH


def get_connection() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    return conn


def init_db() -> None:
    conn = get_connection()
    try:
        cursor = conn.cursor()
        cursor.execute(
            """
            CREATE TABLE IF NOT EXISTS documents (
                id TEXT PRIMARY KEY,
                filename TEXT NOT NULL,
                stored_name TEXT NOT NULL,
                category TEXT NOT NULL,
                size_bytes INTEGER NOT NULL,
                uploaded_by TEXT NOT NULL,
                created_at TEXT NOT NULL
            )
            """
        )
        cursor.execute(
            """
            CREATE TABLE IF NOT EXISTS room_notes (
                room_id TEXT PRIMARY KEY,
                content TEXT NOT NULL,
                updated_by TEXT NOT NULL,
                updated_at TEXT NOT NULL
            )
            """
        )
        cursor.execute(
            """
            CREATE TABLE IF NOT EXISTS practice_feedback (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                author TEXT NOT NULL,
                elapsed_seconds INTEGER NOT NULL,
                note TEXT NOT NULL,
                created_at TEXT NOT NULL
            )
            """
        )
        cursor.execute(
            "SELECT COUNT(*) AS count FROM room_notes WHERE room_id = ?",
            ("diskusi",),
        )
        row = cursor.fetchone()
        if row is not None and row["count"] == 0:
            cursor.execute(
                """
                INSERT INTO room_notes (room_id, content, updated_by, updated_at)
                VALUES (?, ?, ?, datetime('now'))
                """,
                (
                    "diskusi",
                    "Shared Discussion Notes\n- Walk into Ruang Diskusi to collaborate in real time.",
                    "system",
                ),
            )
        conn.commit()
    finally:
        conn.close()
