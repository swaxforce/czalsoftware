"""Istege bagli profil fotografi (avatar_url)

Revision ID: h4c5d6e7f809
Revises: e2f3a4b5c6d7
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "h4c5d6e7f809"
down_revision: Union[str, None] = "e2f3a4b5c6d7"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Uye kartlarinda (ProfileCard) gorsel olarak kullanilir. Dosya YUKLENMEZ;
    # kullanici bir URL yazar, resim yoksa arayuz isimden avatar uretir.
    op.add_column(
        "users",
        sa.Column("avatar_url", sa.String(length=500), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("users", "avatar_url")
