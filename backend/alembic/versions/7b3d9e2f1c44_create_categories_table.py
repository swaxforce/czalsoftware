"""create categories table

Revision ID: 7b3d9e2f1c44
Revises: 58644e26d83a
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "7b3d9e2f1c44"
down_revision: Union[str, None] = "58644e26d83a"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "categories",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("name", sa.String(length=100), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("updated_at", sa.DateTime(), nullable=False),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("name"),
    )
    op.create_index(op.f("ix_categories_id"), "categories", ["id"], unique=False)


def downgrade() -> None:
    op.drop_index(op.f("ix_categories_id"), table_name="categories")
    op.drop_table("categories")