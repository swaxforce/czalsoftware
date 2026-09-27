"""add editable user profile fields

Revision ID: f1a2b3c4d5e6
Revises: e7f8a9b0c123
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "f1a2b3c4d5e6"
down_revision: Union[str, None] = "e7f8a9b0c123"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    category = sa.Enum("STUDENT", "ALUMNI", "TEACHER", "OTHER", name="membercategory")
    category.create(op.get_bind(), checkfirst=True)
    op.add_column("users", sa.Column("category", category, nullable=True))
    op.add_column("users", sa.Column("active", sa.Boolean(), nullable=True))
    op.add_column("users", sa.Column("grade", sa.String(length=50), nullable=True))
    op.add_column("users", sa.Column("team_role", sa.String(length=100), nullable=True))
    op.add_column("users", sa.Column("project_association", sa.String(length=200), nullable=True))
    op.execute("UPDATE users SET category = 'STUDENT', active = true")
    op.alter_column("users", "category", nullable=False)
    op.alter_column("users", "active", nullable=False)


def downgrade() -> None:
    op.drop_column("users", "project_association")
    op.drop_column("users", "team_role")
    op.drop_column("users", "grade")
    op.drop_column("users", "active")
    op.drop_column("users", "category")
    sa.Enum(name="membercategory").drop(op.get_bind(), checkfirst=True)
