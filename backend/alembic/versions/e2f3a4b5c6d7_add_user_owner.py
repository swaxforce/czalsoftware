"""Kurucu (owner) admin koruması

Revision ID: e2f3a4b5c6d7
Revises: d1e2f3a4b5c6
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "e2f3a4b5c6d7"
down_revision: Union[str, None] = "d1e2f3a4b5c6"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "users",
        sa.Column("is_owner", sa.Boolean(), nullable=False, server_default=sa.false()),
    )
    # Mevcut kurulumda "kurucu" = en eski admin hesabi. Boylece bugune kadar
    # elle acilan hesaplarda da koruma devreye girer (kolon bos kalmasin).
    op.execute(
        "UPDATE users SET is_owner = true "
        "WHERE id = (SELECT id FROM users WHERE role = 'admin' ORDER BY id LIMIT 1)"
    )


def downgrade() -> None:
    op.drop_column("users", "is_owner")