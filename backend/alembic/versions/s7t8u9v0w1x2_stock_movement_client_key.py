"""stock_movements.client_key kolonu.

Alembic basligi:
    Revision ID: s7t8u9v0w1x2
    Revises: r6s7t8u9v0w1
    Create Date: 2027-01-02

QR ile stok dusurmede ayni onayin iki kez yazilmamasi icin. Var olan
hareketler NULL kalir; hicbir kayit degismez.
"""
from alembic import context, op
import sqlalchemy as sa

revision = "s7t8u9v0w1x2"
down_revision = "r6s7t8u9v0w1"
branch_labels = None
depends_on = None

TABLO = "stock_movements"
INDEKS = "uq_stock_movements_client_key"


def upgrade() -> None:
    # Sema onarimi kolonu onceden eklemis olabilir (benzersizlik olmadan).
    kolon_var = benzersiz_var = False
    if not context.is_offline_mode():
        bakis = sa.inspect(op.get_bind())
        kolon_var = any(k["name"] == "client_key" for k in bakis.get_columns(TABLO))
        benzersiz_var = any(
            k["column_names"] == ["client_key"]
            for k in [
                *bakis.get_unique_constraints(TABLO),
                *(i for i in bakis.get_indexes(TABLO) if i.get("unique")),
            ]
        )
    if not kolon_var:
        op.add_column(TABLO, sa.Column("client_key", sa.String(64), nullable=True))
    if not benzersiz_var:
        op.create_index(INDEKS, TABLO, ["client_key"], unique=True)


def downgrade() -> None:
    op.drop_index(INDEKS, table_name=TABLO)
    op.drop_column(TABLO, "client_key")
