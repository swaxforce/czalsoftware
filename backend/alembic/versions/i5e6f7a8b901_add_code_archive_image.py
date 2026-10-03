"""Kod arsivine gorsel (image_url) alani

Revision ID: i5e6f7a8b901
Revises: h4c5d6e7f809
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "i5e6f7a8b901"
down_revision: Union[str, None] = "h4c5d6e7f809"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Kod arsivinde gorsel gosterimi icin. Dosya YUKLENMEZ; kullanici bir
    # URL yazar (Google Drive paylasim baglantisi da olabilir), arayuz onu
    # dogrudan gosterilebilir bir adrese cevirir.
    op.add_column(
        "code_entries",
        sa.Column("image_url", sa.String(length=2048), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("code_entries", "image_url")