"""create finance transactions table

Revision ID: 20261206_0002
Revises: 20260725_0001
Create Date: 2026-12-06
"""

from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect


revision = "20261206_0002"
down_revision = "20260725_0001"
branch_labels = None
depends_on = None


def upgrade():
    bind = op.get_bind()
    if not inspect(bind).has_table("products"):
        # The application historically created products with SQLAlchemy before
        # Alembic was introduced. Keep a fresh Alembic database installable.
        op.create_table(
            "products",
            sa.Column("id", sa.Integer(), nullable=False),
            sa.Column("name", sa.String(length=200), nullable=False),
            sa.Column("slug", sa.String(length=200), nullable=False),
            sa.Column("description", sa.String(length=2000), nullable=True),
            sa.Column("price", sa.Float(), nullable=False),
            sa.Column("category_id", sa.Integer(), nullable=True),
            sa.Column("sizes", sa.JSON(), nullable=True),
            sa.Column("colors", sa.JSON(), nullable=True),
            sa.Column("images", sa.JSON(), nullable=True),
            sa.Column("availability_note", sa.String(length=200), nullable=True),
            sa.Column("is_featured", sa.Boolean(), nullable=True),
            sa.Column("is_sold", sa.Boolean(), nullable=True),
            sa.Column("is_active", sa.Boolean(), nullable=True),
            sa.Column("created_at", sa.DateTime(), nullable=True),
            sa.PrimaryKeyConstraint("id"),
            sa.UniqueConstraint("slug"),
        )
        op.create_index(op.f("ix_products_id"), "products", ["id"], unique=False)
        op.create_index(op.f("ix_products_slug"), "products", ["slug"], unique=True)

    if not inspect(bind).has_table("transactions"):
        op.create_table(
            "transactions",
            sa.Column("id", sa.Integer(), nullable=False),
            sa.Column("type", sa.String(length=20), nullable=False),
            sa.Column("amount", sa.Integer(), nullable=False),
            sa.Column("category", sa.String(length=100), nullable=False),
            sa.Column("description", sa.String(length=1000), nullable=True),
            sa.Column("date", sa.Date(), nullable=False),
            sa.Column("payment_method", sa.String(length=20), nullable=False),
            sa.Column("product_id", sa.Integer(), nullable=True),
            sa.Column("created_at", sa.DateTime(), nullable=False),
            sa.Column("updated_at", sa.DateTime(), nullable=False),
            sa.ForeignKeyConstraint(["product_id"], ["products.id"]),
            sa.PrimaryKeyConstraint("id"),
        )
    existing_indexes = {index["name"] for index in inspect(bind).get_indexes("transactions")}
    if "ix_transactions_id" not in existing_indexes:
        op.create_index(op.f("ix_transactions_id"), "transactions", ["id"], unique=False)
    if "ix_transactions_product_id" not in existing_indexes:
        op.create_index(op.f("ix_transactions_product_id"), "transactions", ["product_id"], unique=False)


def downgrade():
    op.drop_index(op.f("ix_transactions_product_id"), table_name="transactions")
    op.drop_index(op.f("ix_transactions_id"), table_name="transactions")
    op.drop_table("transactions")
