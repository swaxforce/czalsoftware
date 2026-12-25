"""email_verification_tokens tablosu ve users.email_verified kolonu.

Alembic basligi:
    Revision ID: p4q5r6s7t8u9
    Revises: o3p4q5r6s7t8
    Create Date: 2026-12-25

Mevcut kullanicilar ve yoneticiler kilitlenmesin diye `users.email_verified`
kolonu `server_default=sa.true()` ile eklenir; yeni kayitlar e-posta dogrulama
akisi aktifken `false` olarak acilir ve 6 haneli kodla dogrulanir.
"""
from alembic import context, op
import sqlalchemy as sa

revision = "p4q5r6s7t8u9"
down_revision = "o3p4q5r6s7t8"
branch_labels = None
depends_on = None


def _tablo_var_mi(baglanti, tablo: str) -> bool:
    if context.is_offline_mode() or baglanti is None or baglanti.dialect.name == "mock":
        return False
    try:
        if baglanti.dialect.name == "sqlite":
            sonuc = baglanti.execute(
                sa.text("SELECT 1 FROM sqlite_master WHERE type='table' AND name=:t"),
                {"t": tablo},
            ).first()
            return sonuc is not None
        sonuc = baglanti.execute(
            sa.text(
                "SELECT 1 FROM information_schema.tables"
                " WHERE table_schema = 'public' AND table_name = :t"
            ),
            {"t": tablo},
        ).first()
        return sonuc is not None
    except Exception:
        return False


def _kolon_var_mi(baglanti, tablo: str, kolon: str) -> bool:
    if context.is_offline_mode() or baglanti is None or baglanti.dialect.name == "mock":
        return False
    try:
        if baglanti.dialect.name == "sqlite":
            rows = baglanti.execute(sa.text(f"PRAGMA table_info({tablo})")).fetchall()
            return any(r[1] == kolon for r in rows)
        sonuc = baglanti.execute(
            sa.text(
                "SELECT 1 FROM information_schema.columns"
                " WHERE table_schema = 'public' AND table_name = :t AND column_name = :c"
            ),
            {"t": tablo, "c": kolon},
        ).first()
        return sonuc is not None
    except Exception:
        return False


def upgrade() -> None:
    bind = op.get_bind()

    if not _kolon_var_mi(bind, "users", "email_verified"):
        op.add_column(
            "users",
            sa.Column(
                "email_verified",
                sa.Boolean(),
                nullable=False,
                server_default=sa.true(),
            ),
        )

    if not _tablo_var_mi(bind, "email_verification_tokens"):
        op.create_table(
            "email_verification_tokens",
            sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
            sa.Column(
                "user_id",
                sa.Integer(),
                sa.ForeignKey("users.id", ondelete="CASCADE"),
                nullable=False,
            ),
            sa.Column("code_hash", sa.String(length=64), nullable=False),
            sa.Column(
                "attempts",
                sa.Integer(),
                nullable=False,
                server_default=sa.text("0"),
            ),
            sa.Column(
                "created_at",
                sa.DateTime(timezone=True),
                server_default=sa.func.now(),
                nullable=False,
            ),
            sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("used_at", sa.DateTime(timezone=True), nullable=True),
        )
        op.create_index(
            "ix_email_verification_tokens_user_id",
            "email_verification_tokens",
            ["user_id"],
        )
        op.create_index(
            "ix_email_verification_tokens_code_hash",
            "email_verification_tokens",
            ["code_hash"],
        )


def downgrade() -> None:
    op.drop_index(
        "ix_email_verification_tokens_code_hash",
        table_name="email_verification_tokens",
    )
    op.drop_index(
        "ix_email_verification_tokens_user_id",
        table_name="email_verification_tokens",
    )
    op.drop_table("email_verification_tokens")
    op.drop_column("users", "email_verified")
