"""create users table

Revision ID: 20261227_02
Revises: 20261227_01
Create Date: 2026-12-27 00:00:00

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "20261227_02"
down_revision: str | None = "20261227_01"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "users",
        sa.Column(
            "id",
            sa.Integer(),
            sa.Identity(always=True, start=1, cycle=False),
            nullable=False,
        ),
        sa.Column("username", sa.String(length=32), nullable=False),
        sa.Column("password_hash", sa.String(length=255), nullable=False),
        sa.Column(
            "role",
            sa.String(length=20),
            server_default="requester",
            nullable=False,
        ),
        sa.CheckConstraint(
            "length(username) BETWEEN 3 AND 32",
            name="ck_users_username_length",
        ),
        sa.CheckConstraint(
            "username = lower(username)",
            name="ck_users_username_lowercase",
        ),
        sa.CheckConstraint(
            "username ~ '^[a-z0-9_]+$'",
            name="ck_users_username_format",
        ).ddl_if(dialect="postgresql"),
        sa.CheckConstraint(
            "role IN ('requester', 'reviewer', 'admin')",
            name="ck_users_role",
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("username"),
    )


def downgrade() -> None:
    op.drop_table("users")
