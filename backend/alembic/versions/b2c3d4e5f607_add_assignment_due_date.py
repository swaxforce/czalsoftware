"""Zimmete opsiyonel iade tarihi (gecikme uyarisi icin)

Revision ID: b2c3d4e5f607
Revises: a9f1e2d3c4b5
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "b2c3d4e5f607"
down_revision: Union[str, None] = "a9f1e2d3c4b5"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "equipment_assignments",
        sa.Column("due_date", sa.Date(), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("equipment_assignments", "due_date")
