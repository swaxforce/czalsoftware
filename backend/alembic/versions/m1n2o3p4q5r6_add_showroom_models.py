"""Kulüp tarafından yüklenen 3B vitrin modelleri (showroom_models).

Alembic başlığı:
    Revision ID: m1n2o3p4q5r6
    Revises: k7l8m9n0o1p2
    Create Date: 2026-04-11

Neden:
    Kullanıcı talebi: "3B model yüklenebilir hale getirebilir miyiz, bizim
    robotların 3B modellerini yükleriz ve kontrol etmesini kolaylaştırsak."

    Render Free planda kalıcı disk olmadığı için yüklenen dosya diskte
    saklanamaz (her deploy'da silinir). Model baytları bu yüzden Neon'da
    tutulur; `/api/v1/showroom/models/{id}` oradan servis eder.
"""
from alembic import op
import sqlalchemy as sa

revision = "m1n2o3p4q5r6"
down_revision = "k7l8m9n0o1p2"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "showroom_models",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("name", sa.String(length=120), nullable=False),
        # Model dosyasının kendisi. Postgres'ta BYTEA.
        sa.Column("data", sa.LargeBinary(), nullable=False),
        sa.Column(
            "media_type", sa.String(length=60), nullable=False,
            server_default="model/gltf-binary",
        ),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("uploader_id", sa.Integer(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True),
                  server_default=sa.func.now(), nullable=False),
        sa.ForeignKeyConstraint(
            ["uploader_id"], ["users.id"], ondelete="SET NULL",
        ),
    )
    op.create_index("ix_showroom_models_id", "showroom_models", ["id"])


def downgrade() -> None:
    op.drop_index("ix_showroom_models_id", table_name="showroom_models")
    op.drop_table("showroom_models")