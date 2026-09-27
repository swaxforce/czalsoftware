"""add locations and stock fields

Revision ID: c4e8a1d6f203
Revises: 9f2c1b7e4a10
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "c4e8a1d6f203"
down_revision: Union[str, None] = "9f2c1b7e4a10"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "locations",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("name", sa.String(length=100), nullable=False),
        sa.Column("kind", sa.Enum("ROOM", "CABINET", "SHELF", "BIN", name="locationkind"), nullable=False),
        sa.Column("parent_id", sa.Integer(), nullable=True),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.ForeignKeyConstraint(["parent_id"], ["locations.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_locations_id"), "locations", ["id"], unique=False)
    op.add_column("items", sa.Column("location_id", sa.Integer(), nullable=True))
    op.add_column("items", sa.Column("quantity", sa.Integer(), nullable=False, server_default="0"))
    op.add_column("items", sa.Column("min_quantity", sa.Integer(), nullable=False, server_default="0"))
    op.create_foreign_key("fk_items_location_id", "items", "locations", ["location_id"], ["id"])


def downgrade() -> None:
    op.drop_constraint("fk_items_location_id", "items", type_="foreignkey")
    op.drop_column("items", "min_quantity")
    op.drop_column("items", "quantity")
    op.drop_column("items", "location_id")
    op.drop_index(op.f("ix_locations_id"), table_name="locations")
    op.drop_table("locations")
    op.execute("DROP TYPE IF EXISTS locationkind")