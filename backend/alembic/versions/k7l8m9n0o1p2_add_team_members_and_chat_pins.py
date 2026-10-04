"""Ekip üyelik tablosu + sohbet sabitleme/düzenleme alanları (team_members, pinned_until).

Alembic başlığı:
    Revision ID: k7l8m9n0o1p2
    Revises: j6a7b8c9d0e1
    Create Date: 2026-04-10

Neden:
  1. `team_members` tablosu — "ekip sohbeti yalnızca o ekipteki kişileri
     görsün" kuralının dayanağı. Daha önce üyelik dolaylı hesaplanıyordu
     (kim sohbete yazdıysa üyeydi); bu yüzden kural hiçbir zaman garanti
     edilemiyordu. Artık üyelik açıkça saklanır.
  2. `chat_messages.pinned_until` — sabitlenen mesaj haftalık temizlikten
     korunur ve belirlenen tarihe kadar silinmez (2 hafta / 1 ay / 2 ay).
  3. `chat_messages.pinned_by_id`, `edited_at` — sabitleyen kişi ve
     "düzenlendi" rozeti için.
"""
from alembic import op
import sqlalchemy as sa

revision = "k7l8m9n0o1p2"
# Zincir mevcut HEAD'den (`j6a7b8c9d0e1`) devam eder. Tek head şart: buraya
# başka bir revision yazılırsa alembic "multiple heads" hatası verir ve
# `upgrade head` belirsizleşir.
#
# NOT: SQLite'ta `alembic upgrade head` zaten `c4e8a1d6f203` adımında
# duruyor (o migration `op.create_foreign_key` kullanıyor; SQLite ALTER
# CONSTRAINT desteklemiyor). Bu depoda ÖNCEDEN var olan bir kısıt; canlı
# veritabanı PostgreSQL olduğu için üretimi ETKİLEMEZ. Yerelde tablolar
# `Base.metadata.create_all` ile kurulur.
down_revision = "j6a7b8c9d0e1"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # ── 1) Ekip üyeliği ──────────────────────────────────────────────────
    op.create_table(
        "team_members",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("team_id", sa.Integer(), nullable=False),
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("member_role", sa.String(length=40), nullable=False,
                  server_default="uye"),
        sa.Column("added_by_id", sa.Integer(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True),
                  server_default=sa.func.now(), nullable=False),
        sa.ForeignKeyConstraint(["team_id"], ["teams.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["added_by_id"], ["users.id"]),
        # Aynı kullanıcı aynı ekipe iki kez eklenemez.
        sa.UniqueConstraint("team_id", "user_id", name="uq_team_member"),
    )
    op.create_index("ix_team_members_id", "team_members", ["id"])
    op.create_index("ix_team_members_team_id", "team_members", ["team_id"])
    op.create_index("ix_team_members_user_id", "team_members", ["user_id"])

    # ── 2) Sohbet sabitleme / düzenleme ──────────────────────────────────
    op.add_column(
        "chat_messages",
        sa.Column("pinned_until", sa.DateTime(timezone=True), nullable=True),
    )
    op.add_column(
        "chat_messages", sa.Column("pinned_by_id", sa.Integer(), nullable=True)
    )
    op.add_column(
        "chat_messages", sa.Column("edited_at", sa.DateTime(timezone=True), nullable=True)
    )
    op.create_index(
        "ix_chat_messages_pinned_until", "chat_messages", ["pinned_until"]
    )
    # SQLite FK eklemeyi desteklemez ("ALTER of constraints" yok); batch
    # mode tabloyu kopyala-yeniden adlandırarak aynı sonucu verir.
    with op.batch_alter_table("chat_messages") as batch:
        batch.create_foreign_key(
            "fk_chat_messages_pinned_by",
            "users",
            ["pinned_by_id"],
            ["id"],
            ondelete="SET NULL",
        )


def downgrade() -> None:
    with op.batch_alter_table("chat_messages") as batch:
        batch.drop_constraint("fk_chat_messages_pinned_by", type_="foreignkey")
    op.drop_index("ix_chat_messages_pinned_until", table_name="chat_messages")
    op.drop_column("chat_messages", "edited_at")
    op.drop_column("chat_messages", "pinned_by_id")
    op.drop_column("chat_messages", "pinned_until")

    op.drop_index("ix_team_members_user_id", table_name="team_members")
    op.drop_index("ix_team_members_team_id", table_name="team_members")
    op.drop_index("ix_team_members_id", table_name="team_members")
    op.drop_table("team_members")