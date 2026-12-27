from datetime import datetime

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    ForeignKey,
    Identity,
    Integer,
    String,
    func,
)
from sqlalchemy.orm import (
    DeclarativeBase,
    Mapped,
    mapped_column,
)


class Base(DeclarativeBase):
    pass


class Record(Base):
    __tablename__ = "records"

    __table_args__ = (
        CheckConstraint(
            "length(trim(title)) BETWEEN 3 AND 120",
            name="ck_records_title_length",
        ),
        CheckConstraint(
            "length(trim(owner)) BETWEEN 1 AND 80",
            name="ck_records_owner_length",
        ),
        CheckConstraint(
            "length(description) <= 2000",
            name="ck_records_description_length",
        ),
        CheckConstraint(
            "category IN ('hardware', 'software', 'access', 'other')",
            name="ck_records_category",
        ),
        CheckConstraint(
            "status IN ('new', 'in_review', 'approved', 'fulfilled', 'rejected')",
            name="ck_records_status",
        ),
    )

    id: Mapped[int] = mapped_column(
        Integer,
        Identity(always=True, start=1, cycle=False),
        primary_key=True,
    )

    title: Mapped[str] = mapped_column(
        String(120),
        nullable=False,
    )

    description: Mapped[str] = mapped_column(
        String(2000),
        nullable=False,
        server_default="",
    )

    owner: Mapped[str] = mapped_column(
        String(80),
        nullable=False,
    )

    owner_user_id: Mapped[int | None] = mapped_column(
        ForeignKey("users.id"),
        nullable=True,
    )

    category: Mapped[str] = mapped_column(
        String(20),
        nullable=False,
    )

    status: Mapped[str] = mapped_column(
        String(20),
        nullable=False,
        server_default="new",
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )

    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )


class User(Base):
    __tablename__ = "users"

    __table_args__ = (
        CheckConstraint(
            "length(username) BETWEEN 3 AND 32",
            name="ck_users_username_length",
        ),
        CheckConstraint(
            "username = lower(username)",
            name="ck_users_username_lowercase",
        ),
        CheckConstraint(
            "username ~ '^[a-z0-9_]+$'",
            name="ck_users_username_format",
        ).ddl_if(dialect="postgresql"),
        CheckConstraint(
            "role IN ('requester', 'reviewer', 'admin')",
            name="ck_users_role",
        ),
    )

    id: Mapped[int] = mapped_column(
        Integer,
        Identity(always=True, start=1, cycle=False),
        primary_key=True,
    )

    username: Mapped[str] = mapped_column(
        String(32),
        nullable=False,
        unique=True,
    )

    password_hash: Mapped[str] = mapped_column(
        String(255),
        nullable=False,
    )

    role: Mapped[str] = mapped_column(
        String(20),
        nullable=False,
        server_default="requester",
    )
