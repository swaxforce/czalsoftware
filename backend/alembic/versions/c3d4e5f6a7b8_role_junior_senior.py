"""role: comez/yetkili -> junior/senior + native enum -> varchar

Revision ID: c3d4e5f6a7b8
Revises: a1b2c3d4e5f6
Create Date: 2026-09-27

Neden gerekli?
-------------
`users.role` kolonu ilk migration'da elle yazilmis `userrole` enum tipi ile
('admin', 'yetkili', 'comez' etiketleri) olusturulmustu. SQLAlchemy ise
`Enum(PyEnum)` ile varsayilan olarak enum ISIMLERINI (ADMIN / YETKILI / COMEZ)
yazmaya calisiyor. Bu uyumsuzluk canli ortamda kayit sirasinda
"invalid input value for enum userrole" hatasi (HTTP 500) uretiyordu.

Bu migration:
  1. `users.role` kolonunu varchar(20)'ye cevirir,
  2. mevcut kayitlari buyuk/kucuk harf ve Turkce karakter farklarini tolere
     ederek yeni degerlere tasir:  admin -> admin, yetkili -> senior,
     comez -> junior,
  3. varsayilan degeri 'junior' yapar.
"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision: str = "c3d4e5f6a7b8"
down_revision: Union[str, None] = "a1b2c3d4e5f6"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


# Turkce karakterleri ASCII karsiliklarina indirip kucuk harfe ceviren ifade.
# Ornek: 'ÇÖMEZ' -> 'comez', 'çömez' -> 'comez', 'YETKILI' -> 'yetkili'
_NORMALIZED_ROLE = "lower(translate(role::text, 'ÇÖÜĞİŞçöüğış', 'COUGIScougis'))"

_ROLE_CASE = f"""
    CASE {_NORMALIZED_ROLE}
        WHEN 'admin'   THEN 'admin'
        WHEN 'yetkili' THEN 'senior'
        WHEN 'senior'  THEN 'senior'
        WHEN 'comez'   THEN 'junior'
        WHEN 'junior'  THEN 'junior'
        ELSE 'junior'
    END
"""


def upgrade() -> None:
    bind = op.get_bind()

    if bind.dialect.name != "postgresql":
        # SQLite ve benzeri ortamlarda kolon zaten varchar; sadece veriyi tasi.
        op.execute(sa.text("UPDATE users SET role = 'senior' WHERE role IN ('yetkili', 'YETKILI')"))
        op.execute(
            sa.text(
                "UPDATE users SET role = 'junior' "
                "WHERE role IN ('çömez', 'ÇÖMEZ', 'comez', 'COMEZ')"
            )
        )
        return

    # Native enum -> varchar: boylece SQLAlchemy'nin gonderdigi kucuk harfli
    # degerler (admin/junior/senior) dogrudan saklanabilir.
    op.execute(
        sa.text(
            f"ALTER TABLE users ALTER COLUMN role TYPE varchar(20) USING ({_ROLE_CASE})"
        )
    )
    op.execute(sa.text("ALTER TABLE users ALTER COLUMN role SET DEFAULT 'junior'"))
    op.execute(sa.text("ALTER TABLE users ALTER COLUMN role SET NOT NULL"))
    # NOT: eski `userrole` tipini silmiyoruz; baska bir nesne ona bagliysa
    # (veya offline SQL uretiminde) hata vermemesi icin yerinde birakiyoruz.


def downgrade() -> None:
    bind = op.get_bind()

    if bind.dialect.name != "postgresql":
        op.execute(sa.text("UPDATE users SET role = 'yetkili' WHERE role = 'senior'"))
        op.execute(sa.text("UPDATE users SET role = 'çömez' WHERE role = 'junior'"))
        return

    # Eski role adlarina geri don; kolonu varchar olarak birakiyoruz cunku
    # eski `userrole` enum tipi SQLAlchemy ile uyumsuzdu (bkz. dosya basligi).
    op.execute(
        sa.text(
            "ALTER TABLE users ALTER COLUMN role TYPE varchar(20) USING ("
            "CASE role WHEN 'senior' THEN 'yetkili' WHEN 'junior' THEN 'çömez' "
            "ELSE 'admin' END)"
        )
    )
