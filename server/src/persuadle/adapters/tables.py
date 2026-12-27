from sqlalchemy import Column, Date, DateTime, Integer, MetaData, String, Table
from sqlalchemy.dialects.postgresql import JSONB, UUID

metadata = MetaData()

usage = Table(
    "usage",
    metadata,
    Column("bucket", String(80), primary_key=True),
    Column("day", Date, primary_key=True),
    Column("used", Integer, nullable=False),
)

saves = Table(
    "saves",
    metadata,
    Column("player", UUID(as_uuid=False), primary_key=True),
    Column("revision", Integer, nullable=False),
    Column("adventurer", JSONB, nullable=False),
    Column("updated_at", DateTime(timezone=True), nullable=False),
)
