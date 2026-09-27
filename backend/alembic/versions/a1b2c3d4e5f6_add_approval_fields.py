"""add full_name, phone, pending approval fields

Revision ID: a1b2c3d4e5f6
Revises: f1a2b3c4d5e6
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "a1b2c3d4e5f6"
down_revision: Union[str, None] = "b8c9d0e1f234"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("users", sa.Column("full_name", sa.String(length=100), nullable=True))
    op.add_column("users", sa.Column("phone", sa.String(length=30), nullable=True))
    # Onay akisi: yeni kayitlar active=false gelir, admin onaylayinca true olur.
    # Mevcut kullanicilari bozmamak icin default true birakiyoruz.
    op.execute("UPDATE users SET active = true WHERE active IS NULL")


def downgrade() -> None:
    op.drop_column("users", "phone")
    op.drop_column("users", "full_name")
