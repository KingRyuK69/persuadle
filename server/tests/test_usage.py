import asyncio
import os
from collections.abc import AsyncGenerator
from datetime import date

import pytest
from sqlalchemy import delete
from sqlalchemy.ext.asyncio import create_async_engine

from persuadle.adapters.tables import metadata, usage
from persuadle.adapters.usage.memory import MemoryUsageLedger
from persuadle.adapters.usage.postgres import PostgresUsageLedger
from persuadle.domain.errors import ProviderUnavailableError
from persuadle.ports.usage import UsageLedger
from persuadle.services.budget import Budget, Limits

DATABASE = os.environ.get("PERSUADLE_TEST_DATABASE_URL")
TODAY = date(2027, 1, 1)


@pytest.fixture(params=["memory", "postgres"])
async def ledger(request: pytest.FixtureRequest) -> AsyncGenerator[UsageLedger]:
    if request.param == "memory":
        yield MemoryUsageLedger()
        return
    if not DATABASE:
        pytest.skip("PERSUADLE_TEST_DATABASE_URL is not set")
    engine = create_async_engine(DATABASE)
    async with engine.begin() as connection:
        await connection.run_sync(metadata.create_all)
        await connection.execute(delete(usage))
    yield PostgresUsageLedger(engine)
    await engine.dispose()


async def test_stops_exactly_at_the_limit(ledger: UsageLedger) -> None:
    assert not await ledger.take("a", TODAY, 11, 10)
    assert await ledger.take("a", TODAY, 7, 10)
    assert not await ledger.take("a", TODAY, 4, 10)
    assert await ledger.take("a", TODAY, 3, 10)
    assert await ledger.take("b", TODAY, 10, 10)
    assert await ledger.take("a", date(2027, 1, 2), 10, 10)


async def test_parallel_requests_cannot_overspend(ledger: UsageLedger) -> None:
    results = await asyncio.gather(*(ledger.take("rush", TODAY, 1, 10) for _ in range(40)))
    assert sum(results) == 10


async def test_one_player_cannot_use_everyones_share() -> None:
    limits = Limits(2, 3, 10, 10, 10, 10)
    budget = Budget(MemoryUsageLedger(), limits)
    assert [await budget.allow_turn("greedy") for _ in range(3)] == [True, True, False]
    assert [await budget.allow_turn(p) for p in ("b", "c")] == [True, False]


async def test_a_broken_ledger_means_no_spending() -> None:
    class Broken:
        async def take(self, bucket: str, day: date, amount: int, limit: int) -> bool:
            raise ProviderUnavailableError("database is down")

    assert not await Budget(Broken(), Limits(9, 9, 9, 9, 9, 9)).allow_turn("a")
