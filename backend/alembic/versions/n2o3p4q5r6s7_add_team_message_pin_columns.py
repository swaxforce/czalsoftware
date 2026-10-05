"""team_messages tablosuna eksik kalan pinned_until / edited_at kolonlari.

Alembic başlığı:
    Revision ID: n2o3p4q5r6s7
    Revises: m1n2o3p4q5r6
    Create Date: 2026-04-12

Neden (canlı hata):
  Kullanıcı "EKİP SİLerken hata veriyor" ve konsolda
    GET /api/v1/teams/2/messages -> 500
  bildirdi. Sebep tam olarak bu eksiklikti:

  `k7l8m9n0o1p2` migration'ı sabitleme alanlarını (`pinned_until`,
  `edited_at`) YALNIZCA `chat_messages` tablosuna eklemişti. Oysa
  `app/models/club.py::TeamMessage` da aynı iki kolonu tanımlıyor ve
  `ClubSpace` (ekip sohbeti) bu alanları sorguluyor. Sonuç:
    - SELECT ... `pinned_until`  -> ProgrammingError: column does not exist
    - ekip mesajları listelenemiyor (500)
    - ekip silme akışı da aynı modeli okuduğu için patlıyordu
      (`db.delete(team)` ORM'e satırları yükletirken hata alıyor).

  Yani şema, model tanımlarıyla uyumsuzdu (drift).

Güvenlik:
  - `checkfirst` mantığı: kolonlar zaten varsa ALTER hata verir; migration
    bu durumda sessizce geçer.
  - Mevcut hiçbir veri etkilenmez (yalnızca NULL eklenir).
  - Eski satırlarda `pinned_until = NULL` normal davranıştır (sabit değil).
"""
from alembic import op
import sqlalchemy as sa

revision = "n2o3p4q5r6s7"
down_revision = "m1n2o3p4q5r6"
branch_labels = None
depends_on = None


def _kolon_var_mi(baglanti, tablo, kolon) -> bool:
    """Kolon zaten varsa True. (Tekrar calistirilabilirlik icin.)

    OFFLINE MOD UYARISI: `alembic upgrade --sql` gibi baglantısiz
    (offline) calistirmalarda `op.get_bind()` sahte bir MockConnection
    doner ve `execute` calismaz. O kosulda kontrol ATLANIR ve dogrudan
    kolon uretilir; SQL ciktisi dogru uretilmis olur.
    """
    if baglanti is None or baglanti.dialect.name == "mock":
        return False
    try:
        sonuc = baglanti.execute(sa.text(
            "SELECT 1 FROM information_schema.columns"
            " WHERE table_name = :t AND column_name = :c"
        ), {"t": tablo, "c": kolon}).first()
        return sonuc is not None
    except Exception:
        # Sorgu calistirilamiyorsa (mock/ek yoksa) "yok" say ve eklemeyi dene.
        return False


def _indeks_var_mi(baglanti, indeks_ad) -> bool:
    """Indeks zaten varsa True; offline/mock baglantida False."""
    if baglanti is None or baglanti.dialect.name == "mock":
        return False
    try:
        sonuc = baglanti.execute(sa.text(
            "SELECT 1 FROM pg_indexes WHERE indexname = :i"
        ), {"i": indeks_ad}).first()
        return sonuc is not None
    except Exception:
        return False


def upgrade() -> None:
    bind = op.get_bind()
    eklenenler = []
    for kolon_ad, kolon_tip in (
        ("pinned_until", sa.DateTime(timezone=True)),
        ("edited_at", sa.DateTime(timezone=True)),
    ):
        if _kolon_var_mi(bind, "team_messages", kolon_ad):
            continue
        op.add_column("team_messages", sa.Column(kolon_ad, kolon_tip, nullable=True))
        eklenenler.append(kolon_ad)

    # Sabitli mesajları toplu temizlikte koruyan kısım; sorgular bu indeksi
    # kullanıyor (bkz. _purge_old_team_messages).
    if eklenenler and not _indeks_var_mi(bind, "ix_team_messages_pinned_until"):
        op.create_index(
            "ix_team_messages_pinned_until", "team_messages", ["pinned_until"]
        )


def downgrade() -> None:
    op.drop_index("ix_team_messages_pinned_until", table_name="team_messages")
    op.drop_column("team_messages", "edited_at")
    op.drop_column("team_messages", "pinned_until")