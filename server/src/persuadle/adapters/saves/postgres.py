from collections.abc import AsyncGenerator
from contextlib import asynccontextmanager
from datetime import datetime
from typing import Any

from sqlalchemy import delete, select, update
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncConnection, AsyncEngine

from persuadle.adapters.tables import saves
from persuadle.domain.errors import ProviderUnavailableError, StaleSaveError
from persuadle.domain.saves import Save


class PostgresSaves:
    def __init__(self, engine: AsyncEngine) -> None:
        self._engine = engine

    async def load(self, player: str) -> Save | None:
        async with self._connect() as connection:
            query = select(saves).where(saves.c.player == player)
            row = (await connection.execute(query)).mappings().first()
        return Save(row["revision"], row["adventurer"], row["updated_at"]) if row else None

    async def store(
        self, player: str, adventurer: dict[str, Any], expected: int, now: datetime
    ) -> Save:
        values = {"revision": expected + 1, "adventurer": adventurer, "updated_at": now}
        first = insert(saves).values(player=player, **values).on_conflict_do_nothing()
        later = (
            update(saves)
            .where(saves.c.player == player, saves.c.revision == expected)
            .values(**values)
        )
        async with self._connect() as connection:
            result = await connection.execute(
                (first if expected == 0 else later).returning(saves.c.revision)
            )
            if result.first() is None:
                raise StaleSaveError
        return Save(expected + 1, adventurer, now)

    async def delete(self, player: str) -> None:
        async with self._connect() as connection:
            await connection.execute(delete(saves).where(saves.c.player == player))

    @asynccontextmanager
    async def _connect(self) -> AsyncGenerator[AsyncConnection]:
        try:
            async with self._engine.begin() as connection:
                yield connection
        except SQLAlchemyError as error:
            raise ProviderUnavailableError(f"saves: {type(error).__name__}") from error
