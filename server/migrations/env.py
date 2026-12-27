from alembic import context
from sqlalchemy import create_engine

from persuadle.adapters.tables import metadata
from persuadle.config import Settings

url = Settings().database_url
if url is None:
    raise SystemExit("Set PERSUADLE_DATABASE_URL first")

with create_engine(
    url.get_secret_value(), connect_args={"prepare_threshold": None}
).connect() as connection:
    context.configure(connection=connection, target_metadata=metadata)
    with context.begin_transaction():
        context.run_migrations()
