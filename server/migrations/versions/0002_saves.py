import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0002"
down_revision = "0001"

# Supabase offers every table to browsers through its data API unless these roles are refused.
CLOSE_TO_BROWSERS = """
DO $$
DECLARE browser_role text;
BEGIN
  FOREACH browser_role IN ARRAY ARRAY['anon', 'authenticated'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = browser_role) THEN
      EXECUTE format('REVOKE ALL ON usage, saves, alembic_version FROM %I', browser_role);
    END IF;
  END LOOP;
END $$
"""


def upgrade() -> None:
    op.create_table(
        "saves",
        sa.Column("player", postgresql.UUID(as_uuid=False), primary_key=True),
        sa.Column("revision", sa.Integer, nullable=False),
        sa.Column("adventurer", postgresql.JSONB, nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.execute("ALTER TABLE saves ENABLE ROW LEVEL SECURITY")
    op.execute("ALTER TABLE alembic_version ENABLE ROW LEVEL SECURITY")
    op.execute(CLOSE_TO_BROWSERS)


def downgrade() -> None:
    op.drop_table("saves")
