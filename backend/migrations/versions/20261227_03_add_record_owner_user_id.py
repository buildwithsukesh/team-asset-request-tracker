"""link records to authenticated owners

Revision ID: 20261227_03
Revises: 20261227_02
Create Date: 2026-12-27 00:00:00

Historical records remain unassigned. New authenticated records receive this
foreign key so requester visibility never depends on matching legacy text.
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "20261227_03"
down_revision: str | None = "20261227_02"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "records",
        sa.Column("owner_user_id", sa.Integer(), nullable=True),
    )
    op.create_foreign_key(
        "fk_records_owner_user_id_users",
        "records",
        "users",
        ["owner_user_id"],
        ["id"],
    )


def downgrade() -> None:
    op.drop_constraint(
        "fk_records_owner_user_id_users",
        "records",
        type_="foreignkey",
    )
    op.drop_column("records", "owner_user_id")
