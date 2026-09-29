"""Sohbet (7 gün), ödünç talebi, bakım geçmişi, ürün specs, konum haritası

Revision ID: c3d4e5f6a7b9
Revises: b2c3d4e5f607
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "c3d4e5f6a7b9"
down_revision: Union[str, None] = "b2c3d4e5f607"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # 1) Ürün teknik özellikleri (CPU/RAM/GPU) — JSON metin.
    op.add_column("items", sa.Column("specs", sa.Text(), nullable=True))

    # 2) Konum haritası: SVG oda planı + dolap raf sayısı.
    op.add_column("locations", sa.Column("map_x", sa.Integer(), nullable=True))
    op.add_column("locations", sa.Column("map_y", sa.Integer(), nullable=True))
    op.add_column(
        "locations", sa.Column("map_w", sa.Integer(), nullable=False, server_default="100")
    )
    op.add_column(
        "locations", sa.Column("map_h", sa.Integer(), nullable=False, server_default="100")
    )
    op.add_column(
        "locations", sa.Column("slots", sa.Integer(), nullable=False, server_default="1")
    )

    # 3) Kısa ömürlü sohbet (team_id NULL => kulüp geneli).
    op.create_table(
        "chat_messages",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("team_id", sa.Integer(), nullable=True),
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("content", sa.Text(), nullable=False),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.ForeignKeyConstraint(["team_id"], ["teams.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_chat_messages_id"), "chat_messages", ["id"], unique=False)
    op.create_index(op.f("ix_chat_messages_team_id"), "chat_messages", ["team_id"], unique=False)
    op.create_index(op.f("ix_chat_messages_user_id"), "chat_messages", ["user_id"], unique=False)
    op.create_index(
        op.f("ix_chat_messages_created_at"), "chat_messages", ["created_at"], unique=False
    )

    # 4) Ödünç talepleri (üye ister → staff onaylar → zimmet oluşur).
    op.create_table(
        "loan_requests",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("item_id", sa.Integer(), nullable=False),
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("quantity", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("reason", sa.String(length=500), nullable=True),
        sa.Column(
            "status",
            sa.Enum("PENDING", "APPROVED", "REJECTED", "CANCELLED", name="loanstatus"),
            nullable=False,
            server_default="PENDING",
        ),
        sa.Column("assignment_id", sa.Integer(), nullable=True),
        sa.Column("decided_by_id", sa.Integer(), nullable=True),
        sa.Column("decision_note", sa.String(length=300), nullable=True),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.Column("decided_at", sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(["assignment_id"], ["equipment_assignments.id"]),
        sa.ForeignKeyConstraint(["decided_by_id"], ["users.id"]),
        sa.ForeignKeyConstraint(["item_id"], ["items.id"]),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_loan_requests_id"), "loan_requests", ["id"], unique=False)
    op.create_index(op.f("ix_loan_requests_item_id"), "loan_requests", ["item_id"], unique=False)
    op.create_index(op.f("ix_loan_requests_user_id"), "loan_requests", ["user_id"], unique=False)
    op.create_index(op.f("ix_loan_requests_status"), "loan_requests", ["status"], unique=False)

    # 5) Bakım / arıza geçmişi + hatırlatıcı.
    op.create_table(
        "maintenance_logs",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("item_id", sa.Integer(), nullable=False),
        sa.Column(
            "kind",
            sa.Enum("REPAIR", "PREVENTIVE", "INSPECTION", "CLEANING", name="maintenancekind"),
            nullable=False,
        ),
        sa.Column("description", sa.Text(), nullable=False),
        sa.Column("cost", sa.Integer(), nullable=True),
        sa.Column("resolved", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("resolved_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("next_service_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_by_id", sa.Integer(), nullable=True),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.ForeignKeyConstraint(["created_by_id"], ["users.id"]),
        sa.ForeignKeyConstraint(["item_id"], ["items.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        op.f("ix_maintenance_logs_id"), "maintenance_logs", ["id"], unique=False
    )
    op.create_index(
        op.f("ix_maintenance_logs_item_id"), "maintenance_logs", ["item_id"], unique=False
    )
    op.create_index(
        op.f("ix_maintenance_logs_resolved"), "maintenance_logs", ["resolved"], unique=False
    )


def downgrade() -> None:
    op.drop_table("maintenance_logs")
    op.drop_table("loan_requests")
    op.drop_table("chat_messages")
    for column in ("slots", "map_h", "map_w", "map_y", "map_x"):
        op.drop_column("locations", column)
    op.drop_column("items", "specs")
