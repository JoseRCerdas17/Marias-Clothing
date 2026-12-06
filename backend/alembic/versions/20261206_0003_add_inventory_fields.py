"""add nullable inventory fields to products

Revision ID: 20261206_0003
Revises: 20261206_0002
Create Date: 2026-12-06
"""

from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect


revision = "20261206_0003"
down_revision = "20261206_0002"
branch_labels = None
depends_on = None


def upgrade():
    # Existing rows intentionally remain NULL until the documented manual backfill.
    bind = op.get_bind()
    columns = {column["name"] for column in inspect(bind).get_columns("products")}
    if "stock_quantity" not in columns:
        op.add_column("products", sa.Column("stock_quantity", sa.Integer(), nullable=True))
    if "cost_price" not in columns:
        op.add_column("products", sa.Column("cost_price", sa.Integer(), nullable=True))


def downgrade():
    op.drop_column("products", "cost_price")
    op.drop_column("products", "stock_quantity")
