"""Sifre sifirlama jetonlari tablosu

"Şifremi unuttum" akışı icin. Kullanici e-postasina dusen tek kullanimlik
jeton burada saklanir; ham jeton degil, yalnizca SHA-256 ozeti tutulur.

Revision ID: j6a7b8c9d0e1
Revises: i5e6f7a8b901
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "j6a7b8c9d0e1"
down_revision: Union[str, None] = "i5e6f7a8b901"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Kullanici silindiginde jetonlari da silinir (CASCADE).
    op.create_table(
        "password_reset_tokens",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("user_id", sa.Integer(), nullable=False),
        # Ham jeton DEGIL; sha256 ozeti (64 hex karakter).
        sa.Column("token_hash", sa.String(length=64), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        # Kullanilan jeton isaretlenir; tekrar kullanilamaz.
        sa.Column("used_at", sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(
            ["user_id"], ["users.id"], ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        op.f("ix_password_reset_tokens_id"), "password_reset_tokens", ["id"], unique=False
    )
    op.create_index(
        op.f("ix_password_reset_tokens_user_id"),
        "password_reset_tokens",
        ["user_id"],
        unique=False,
    )
    # token_hash UNIQUE: ayni ozet iki satirda duramaz.
    op.create_index(
        op.f("ix_password_reset_tokens_token_hash"),
        "password_reset_tokens",
        ["token_hash"],
        unique=True,
    )


def downgrade() -> None:
    op.drop_index(
        op.f("ix_password_reset_tokens_token_hash"), table_name="password_reset_tokens"
    )
    op.drop_index(
        op.f("ix_password_reset_tokens_user_id"), table_name="password_reset_tokens"
    )
    op.drop_index(
        op.f("ix_password_reset_tokens_id"), table_name="password_reset_tokens"
    )
    op.drop_table("password_reset_tokens")