"""add product reservations and reservation-linked transactions"""

from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect, text


revision = "20261208_0004"
down_revision = "20261206_0003"
branch_labels = None
depends_on = None


def upgrade():
    bind = op.get_bind()
    inspector = inspect(bind)
    product_columns = {column["name"] for column in inspector.get_columns("products")}
    if "is_reserved" not in product_columns:
        op.add_column("products", sa.Column("is_reserved", sa.Boolean(), nullable=True, server_default=sa.false()))

    transaction_columns = {column["name"] for column in inspector.get_columns("transactions")}
    if "reservation_id" not in transaction_columns:
        op.add_column("transactions", sa.Column("reservation_id", sa.Integer(), nullable=True))

    if not inspector.has_table("reservations"):
        op.create_table(
            "reservations",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("product_id", sa.Integer(), sa.ForeignKey("products.id", ondelete="SET NULL"), nullable=False),
            sa.Column("total_price", sa.Integer(), nullable=False),
            sa.Column("deposit_amount", sa.Integer(), nullable=False),
            sa.Column("customer_name", sa.String(length=200), nullable=True),
            sa.Column("note", sa.String(length=1000), nullable=True),
            sa.Column("hold_until", sa.Date(), nullable=True),
            sa.Column("status", sa.String(length=20), nullable=False, server_default="activa"),
            sa.Column("deposit_transaction_id", sa.Integer(), nullable=True),
            sa.Column("final_transaction_id", sa.Integer(), nullable=True),
            sa.Column("created_at", sa.DateTime(), nullable=False, server_default=sa.func.now()),
            sa.Column("updated_at", sa.DateTime(), nullable=False, server_default=sa.func.now()),
            sa.Column("completed_at", sa.DateTime(), nullable=True),
            sa.Column("cancelled_at", sa.DateTime(), nullable=True),
        )
    inspector = inspect(bind)
    reservation_indexes = {index["name"] for index in inspector.get_indexes("reservations")}
    if "ix_reservations_product_id" not in reservation_indexes:
        op.create_index("ix_reservations_product_id", "reservations", ["product_id"], unique=False)
    if "ix_reservations_id" not in reservation_indexes:
        op.create_index("ix_reservations_id", "reservations", ["id"], unique=False)
    transaction_indexes = {index["name"] for index in inspector.get_indexes("transactions")}
    if "ix_transactions_reservation_id" not in transaction_indexes:
        op.create_index("ix_transactions_reservation_id", "transactions", ["reservation_id"], unique=False)
    bind.execute(text("CREATE UNIQUE INDEX IF NOT EXISTS uq_active_reservation_product ON reservations (product_id) WHERE status = 'activa'"))


def downgrade():
    op.drop_index("uq_active_reservation_product", table_name="reservations")
    op.drop_index("ix_transactions_reservation_id", table_name="transactions")
    op.drop_index("ix_reservations_id", table_name="reservations")
    op.drop_index("ix_reservations_product_id", table_name="reservations")
    op.drop_table("reservations")
    op.drop_column("transactions", "reservation_id")
    op.drop_column("products", "is_reserved")
