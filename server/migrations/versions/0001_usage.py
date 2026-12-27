import sqlalchemy as sa
from alembic import op

revision = "0001"
down_revision = None


def upgrade() -> None:
    op.create_table(
        "usage",
        sa.Column("bucket", sa.String(80), primary_key=True),
        sa.Column("day", sa.Date, primary_key=True),
        sa.Column("used", sa.Integer, nullable=False),
    )
    op.execute("ALTER TABLE usage ENABLE ROW LEVEL SECURITY")


def downgrade() -> None:
    op.drop_table("usage")
