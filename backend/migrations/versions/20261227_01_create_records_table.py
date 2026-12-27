"""create records table

Revision ID: 20261227_01
Revises:
Create Date: 2026-12-27 00:00:00

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "20261227_01"
down_revision: str | None = None
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "records",
        sa.Column(
            "id",
            sa.Integer(),
            sa.Identity(always=True, start=1, cycle=False),
            nullable=False,
        ),
        sa.Column("title", sa.String(length=120), nullable=False),
        sa.Column(
            "description",
            sa.String(length=2000),
            server_default="",
            nullable=False,
        ),
        sa.Column("owner", sa.String(length=80), nullable=False),
        sa.Column("category", sa.String(length=20), nullable=False),
        sa.Column(
            "status",
            sa.String(length=20),
            server_default="new",
            nullable=False,
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.CheckConstraint(
            "length(trim(title)) BETWEEN 3 AND 120",
            name="ck_records_title_length",
        ),
        sa.CheckConstraint(
            "length(trim(owner)) BETWEEN 1 AND 80",
            name="ck_records_owner_length",
        ),
        sa.CheckConstraint(
            "length(description) <= 2000",
            name="ck_records_description_length",
        ),
        sa.CheckConstraint(
            "category IN ('hardware', 'software', 'access', 'other')",
            name="ck_records_category",
        ),
        sa.CheckConstraint(
            "status IN ('new', 'in_review', 'approved', 'fulfilled', 'rejected')",
            name="ck_records_status",
        ),
        sa.PrimaryKeyConstraint("id"),
    )


def downgrade() -> None:
    op.drop_table("records")
