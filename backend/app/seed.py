import os
import re

from sqlalchemy import select, text
from sqlalchemy.orm import Session

from app.models import User
from app.security import hash_password
from app.users import get_user_by_username


def seed_admin(session: Session) -> None:
    if session.get_bind().dialect.name == "postgresql":
        session.execute(text("SELECT pg_advisory_xact_lock(81001)"))

    existing_admin = session.scalar(select(User).where(User.role == "admin").limit(1))

    if existing_admin is not None:
        return

    username = os.environ.get("SEED_ADMIN_USERNAME")

    password = os.environ.get("SEED_ADMIN_PASSWORD")

    if not username or not password:
        raise RuntimeError("Admin seed configuration is required")

    if re.fullmatch(r"[a-z0-9_]{3,32}", username) is None:
        raise RuntimeError("Invalid admin username configuration")

    if not 10 <= len(password) <= 128:
        raise RuntimeError("Invalid admin password configuration")

    if get_user_by_username(session, username) is not None:
        raise RuntimeError("Admin seed username is unavailable")

    admin = User(
        username=username,
        password_hash=hash_password(password),
        role="admin",
    )

    session.add(admin)
