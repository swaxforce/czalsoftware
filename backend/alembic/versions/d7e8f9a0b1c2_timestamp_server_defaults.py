"""zaman damgalari icin veritabani varsayilanlari

Eski migration'lar `created_at` / `updated_at` / `timestamp` kolonlarini
varsayilansiz (NOT NULL) olusturmustu. `server_default=func.now()` yalnizca
DDL urettigi icin uygulama tarafinda deger gonderiliyordu ama kolonun DB
varsayilani yoktu; bu yuzden Neon/Postgres'te her INSERT

    null value in column "created_at" violates not-null constraint

hatasiyla (NotNullViolation) patliyordu. Model tarafinda ORM varsayilani
eklendi; bu migration veritabani seviyesindeki varsayilani da tamamlar.

SQLite gibi ALTER TABLE ... SET DEFAULT desteklemeyen diyalektlerde
migration sessizce atlanir (testler zaten ORM varsayilanini kullanir).

Revision ID: d7e8f9a0b1c2
Revises: c3d4e5f6a7b8
Create Date: 2026-09-28

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'd7e8f9a0b1c2'
down_revision: Union[str, None] = 'c3d4e5f6a7b8'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


# Veritabani varsayilani eksik olan zaman damgasi kolonlari.
_TIMESTAMP_COLUMNS: list[tuple[str, str]] = [
    ("users", "created_at"),
    ("categories", "created_at"),
    ("categories", "updated_at"),
    ("items", "created_at"),
    ("items", "updated_at"),
    ("locations", "created_at"),
    ("stock_movements", "timestamp"),
    ("audit_logs", "timestamp"),
]


def _is_postgres() -> bool:
    return op.get_bind().dialect.name == "postgresql"


def _transactions_table_exists() -> bool:
    """`transactions` tablosu var mi? (offline --sql modda bakilamaz)"""
    try:
        bind = op.get_bind()
        return bind.execute(sa.text("SELECT to_regclass('public.transactions')")).scalar() is not None
    except Exception:
        # --sql (offline) modda introspection yapilamaz; yok varsayiyoruz.
        return False


def upgrade() -> None:
    if not _is_postgres():
        return
    for table, column in _TIMESTAMP_COLUMNS:
        op.alter_column(
            table,
            column,
            existing_type=sa.DateTime(),
            existing_nullable=False,
            server_default=sa.text("now()"),
        )

    # `Transaction` modeli ve Item/User iliskileri var ama hicbir migration
    # `transactions` tablosunu olusturmamisti. Tablo yokken iliskileri
    # dokunan islemler (ornegin kullanici silme kaskadi) 500 veriyordu.
    if not _transactions_table_exists():
        op.create_table(
            "transactions",
            sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
            sa.Column("item_id", sa.Integer(), nullable=False),
            sa.Column("user_id", sa.Integer(), nullable=False),
            sa.Column(
                "action_type",
                sa.Enum(
                    "ASSIGNED",
                    "RELEASED",
                    "CREATED",
                    "UPDATED",
                    name="transactionactiontype",
                ),
                nullable=False,
            ),
            sa.Column("timestamp", sa.DateTime(), nullable=False, server_default=sa.text("now()")),
            sa.ForeignKeyConstraint(["item_id"], ["items.id"]),
            sa.ForeignKeyConstraint(["user_id"], ["users.id"]),
            sa.PrimaryKeyConstraint("id"),
        )
        op.create_index("ix_transactions_id", "transactions", ["id"], unique=False)


def downgrade() -> None:
    if not _is_postgres():
        return
    for table, column in _TIMESTAMP_COLUMNS:
        op.alter_column(
            table,
            column,
            existing_type=sa.DateTime(),
            existing_nullable=False,
            server_default=None,
        )
