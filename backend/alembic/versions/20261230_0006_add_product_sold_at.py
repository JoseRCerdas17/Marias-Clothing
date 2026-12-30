"""add nullable sold_at date to products

Revision ID: 20261230_0006
Revises: 20261223_0005
Create Date: 2026-12-30
"""

from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect


revision = "20261230_0006"
down_revision = "20261223_0005"
branch_labels = None
depends_on = None


def upgrade():
    # Existing rows intentionally remain NULL ("sin fecha") until the
    # documented manual backfill review in scripts/backfill_sold_at.sql.
    bind = op.get_bind()
    inspector = inspect(bind)
    if not inspector.has_table("products"):
        return
    columns = {column["name"] for column in inspector.get_columns("products")}
    if "sold_at" not in columns:
        op.add_column("products", sa.Column("sold_at", sa.Date(), nullable=True))


def downgrade():
    bind = op.get_bind()
    inspector = inspect(bind)
    if not inspector.has_table("products"):
        return
    columns = {column["name"] for column in inspector.get_columns("products")}
    if "sold_at" in columns:
        op.drop_column("products", "sold_at")
