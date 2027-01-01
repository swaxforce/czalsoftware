"""site_contents ve site_images tablolari.

Alembic basligi:
    Revision ID: q5r6s7t8u9v0
    Revises: p4q5r6s7t8u9
    Create Date: 2027-01-01

Ziyaretci sitesindeki sponsor, ekip, proje, haber gibi bolumler panelden
duzenlenebilsin diye iki YENI tablo acar. Var olan hicbir tabloya ve
kayda dokunmaz.
"""
from alembic import context, op
import sqlalchemy as sa

revision = "q5r6s7t8u9v0"
down_revision = "p4q5r6s7t8u9"
branch_labels = None
depends_on = None


def _tablolar() -> set[str]:
    """Sema onarimi tabloyu onceden acmis olabilir; ikinci kez acilmasin."""
    if context.is_offline_mode():
        return set()
    return set(sa.inspect(op.get_bind()).get_table_names())


def upgrade() -> None:
    var_olan = _tablolar()
    if "site_contents" not in var_olan:
        op.create_table(
            "site_contents",
            sa.Column("section", sa.String(length=40), primary_key=True),
            sa.Column("data", sa.JSON(), nullable=False),
            sa.Column("version", sa.Integer(), nullable=False, server_default="1"),
            sa.Column("updated_at", sa.DateTime(timezone=True),
                      server_default=sa.func.now(), nullable=False),
            sa.Column("updated_by", sa.Integer(),
                      sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        )
    if "site_images" not in var_olan:
        op.create_table(
            "site_images",
            sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
            sa.Column("data", sa.LargeBinary(), nullable=False),
            sa.Column("media_type", sa.String(length=40), nullable=False),
            sa.Column("size", sa.Integer(), nullable=False),
            sa.Column("uploader_id", sa.Integer(),
                      sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True),
                      server_default=sa.func.now(), nullable=False),
        )


def downgrade() -> None:
    op.drop_table("site_images")
    op.drop_table("site_contents")
