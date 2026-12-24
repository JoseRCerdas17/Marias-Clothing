"""add raffles and raffle entries"""

from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect


revision = "20261223_0005"
down_revision = "20261208_0004"
branch_labels = None
depends_on = None


def upgrade():
    bind = op.get_bind()
    inspector = inspect(bind)

    if not inspector.has_table("raffles"):
        op.create_table(
            "raffles",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("title", sa.String(length=200), nullable=False),
            sa.Column("prize", sa.String(length=1000), nullable=False),
            sa.Column("status", sa.String(length=20), nullable=False, server_default="borrador"),
            sa.Column("winners_count", sa.Integer(), nullable=False, server_default="1"),
            sa.Column("substitutes_count", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("notes", sa.String(length=1000), nullable=True),
            sa.Column("created_at", sa.DateTime(), nullable=False, server_default=sa.func.now()),
            sa.Column("drawn_at", sa.DateTime(), nullable=True),
        )

    if not inspector.has_table("raffle_entries"):
        op.create_table(
            "raffle_entries",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("raffle_id", sa.Integer(), sa.ForeignKey("raffles.id", ondelete="CASCADE"), nullable=False),
            sa.Column("handle", sa.String(length=30), nullable=False),
            sa.Column("result", sa.String(length=20), nullable=True),
            sa.Column("position", sa.Integer(), nullable=True),
            sa.Column("created_at", sa.DateTime(), nullable=False, server_default=sa.func.now()),
            sa.UniqueConstraint("raffle_id", "handle", name="uq_raffle_entries_raffle_handle"),
        )

    inspector = inspect(bind)
    raffle_indexes = {index["name"] for index in inspector.get_indexes("raffles")}
    if "ix_raffles_id" not in raffle_indexes:
        op.create_index("ix_raffles_id", "raffles", ["id"], unique=False)
    entry_indexes = {index["name"] for index in inspector.get_indexes("raffle_entries")}
    if "ix_raffle_entries_id" not in entry_indexes:
        op.create_index("ix_raffle_entries_id", "raffle_entries", ["id"], unique=False)
    if "ix_raffle_entries_raffle_id" not in entry_indexes:
        op.create_index("ix_raffle_entries_raffle_id", "raffle_entries", ["raffle_id"], unique=False)


def downgrade():
    bind = op.get_bind()
    inspector = inspect(bind)
    if inspector.has_table("raffle_entries"):
        entry_indexes = {index["name"] for index in inspector.get_indexes("raffle_entries")}
        for index_name in ("ix_raffle_entries_raffle_id", "ix_raffle_entries_id"):
            if index_name in entry_indexes:
                op.drop_index(index_name, table_name="raffle_entries")
        op.drop_table("raffle_entries")
    inspector = inspect(bind)
    if inspector.has_table("raffles"):
        raffle_indexes = {index["name"] for index in inspector.get_indexes("raffles")}
        if "ix_raffles_id" in raffle_indexes:
            op.drop_index("ix_raffles_id", table_name="raffles")
        op.drop_table("raffles")
