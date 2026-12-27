from datetime import date

from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncEngine

from persuadle.adapters.tables import usage
from persuadle.domain.errors import ProviderUnavailableError


class PostgresUsageLedger:
    """Counts in one atomic statement, so parallel servers cannot overspend together."""

    def __init__(self, engine: AsyncEngine) -> None:
        self._engine = engine

    async def take(self, bucket: str, day: date, amount: int, limit: int) -> bool:
        if amount > limit:
            return False
        row = insert(usage).values(bucket=bucket, day=day, used=amount)
        total = usage.c.used + row.excluded.used
        statement = row.on_conflict_do_update(
            index_elements=[usage.c.bucket, usage.c.day], set_={"used": total}, where=total <= limit
        ).returning(usage.c.used)
        try:
            async with self._engine.begin() as connection:
                return (await connection.execute(statement)).first() is not None
        except SQLAlchemyError as error:
            raise ProviderUnavailableError(f"usage ledger: {type(error).__name__}") from error
