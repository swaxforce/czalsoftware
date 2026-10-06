"""private_messages tablosu: kişiler arasi ozel sohbet (DM).

Alembic basligi:
    Revision ID: o3p4q5r6s7t8
    Revises: n2o3p4q5r6s7
    Create Date: 2026-04-13

Neden: kullanicinin talebi "kisilerin kendi arasinda konusabilmesi veya
ogrencilerin kendi icinde konusabilmesi". Kulup sohbeti herkese acik ve
haftalik siliniyor; ikil mesajlasma icin AYRI tablo gerekiyor (ozellik:
yalnizca gonderen + alici gorebilir, haftalik supurge dokunmaz).

Guvvenlik:
  - `checkfirst` mantigi: tablo zaten varsa atlanir; migration tekrar
    calistirilabilir kalir.
  - Mevcut hicbir tablo/veri degismez (yalnizca yeni tablo eklenir).
"""
from alembic import op
import sqlalchemy as sa

revision = "o3p4q5r6s7t8"
down_revision = "n2o3p4q5r6s7"
branch_labels = None
depends_on = None


def _tablo_var_mi(baglanti, tablo) -> bool:
    """Tablo zaten varsa True. (Tekrar calistirilebilirlik icin.)

    OFFLINE MOD: `alembic upgrade --sql` baglantisiz calisir; `op.get_bind()`
    MockConnection doner ve `dialect.name == "mock"` olur. Boyle durumda
    kontrol ATLANIR ve dogrudan CREATE uretilir (SQL ciktisi dogru olur).
    """
    if baglanti is None or baglanti.dialect.name == "mock":
        return False
    try:
        sonuc = baglanti.execute(sa.text(
            "SELECT 1 FROM information_schema.tables"
            " WHERE table_schema = 'public' AND table_name = :t"
        ), {"t": tablo}).first()
        return sonuc is not None
    except Exception:
        # Sorgu calistirilamiyorsa (ek yoksa) "yok" say; create_all benzeri
        # deneme yapilir, çakisma olursa yine idempotent kalir.
        return False


def upgrade() -> None:
    bind = op.get_bind()
    if _tablo_var_mi(bind, "private_messages"):
        return

    op.create_table(
        "private_messages",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column(
            "sender_id", sa.Integer(),
            sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False,
        ),
        sa.Column(
            "recipient_id", sa.Integer(),
            sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False,
        ),
        sa.Column("content", sa.Text(), nullable=False),
        sa.Column(
            "created_at", sa.DateTime(timezone=True),
            server_default=sa.func.now(), nullable=False,
        ),
        sa.Column("read_at", sa.DateTime(timezone=True), nullable=True),
    )
    # Konusma listesi sorgulari bu iki indeksi kullanir:
    #   WHERE sender_id = me OR recipient_id = me
    #   WHERE recipient_id = me AND read_at IS NULL  (okunmamis sayaci)
    op.create_index("ix_private_messages_sender_id", "private_messages", ["sender_id"])
    op.create_index("ix_private_messages_recipient_id", "private_messages", ["recipient_id"])
    op.create_index("ix_private_messages_created_at", "private_messages", ["created_at"])


def downgrade() -> None:
    op.drop_index("ix_private_messages_created_at", table_name="private_messages")
    op.drop_index("ix_private_messages_recipient_id", table_name="private_messages")
    op.drop_index("ix_private_messages_sender_id", table_name="private_messages")
    op.drop_table("private_messages")