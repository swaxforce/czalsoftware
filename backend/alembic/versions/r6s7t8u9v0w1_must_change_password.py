"""users.must_change_password kolonu.

Alembic basligi:
    Revision ID: r6s7t8u9v0w1
    Revises: q5r6s7t8u9v0
    Create Date: 2027-01-01

Eski ortak sifreyle giren uyeden yeni sifre istemek icin. Var olan kayitlar
`false` alir; kimse kilitlenmez ya da silinmez.
"""
from alembic import context, op
import sqlalchemy as sa

revision = "r6s7t8u9v0w1"
down_revision = "q5r6s7t8u9v0"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Sema onarimi kolonu onceden eklemis olabilir.
    if not context.is_offline_mode():
        kolonlar = {k["name"] for k in sa.inspect(op.get_bind()).get_columns("users")}
        if "must_change_password" in kolonlar:
            return
    op.add_column("users", sa.Column(
        "must_change_password", sa.Boolean(), nullable=False, server_default=sa.false(),
    ))


def downgrade() -> None:
    op.drop_column("users", "must_change_password")
