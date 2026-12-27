import asyncio
import json
import os
from collections.abc import AsyncGenerator, Iterator
from dataclasses import replace
from datetime import UTC, datetime, timedelta
from typing import Any
from uuid import uuid4

import httpx
import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import ec
from fastapi import FastAPI
from fastapi.testclient import TestClient
from jwt.algorithms import ECAlgorithm
from sqlalchemy import delete
from sqlalchemy.ext.asyncio import create_async_engine

from persuadle.adapters.identity.supabase import SupabaseIdentity
from persuadle.adapters.saves.memory import MemorySaves
from persuadle.adapters.saves.postgres import PostgresSaves
from persuadle.adapters.tables import metadata, saves
from persuadle.config import Settings
from persuadle.domain.errors import ImpossibleSaveError, NotSignedInError, StaleSaveError
from persuadle.entrypoints.api import create_app
from persuadle.ports.saves import SaveRepository
from persuadle.services.progress import Progress

PROJECT = "https://project.supabase.co"
ISSUER = f"{PROJECT}/auth/v1"
KEY = ec.generate_private_key(ec.SECP256R1())
OTHER_KEY = ec.generate_private_key(ec.SECP256R1())
NOW = datetime(2027, 1, 1, tzinfo=UTC)
DATABASE = os.environ.get("PERSUADLE_TEST_DATABASE_URL")
ADVENTURER: dict[str, Any] = {
    "version": 3,
    "name": "Mira",
    "look": "suri",
    "xp": 100,
    "gold": 50,
    "ore": 2,
    "blade": 1,
    "questsDone": 2,
    "progress": 0,
    "bestRaceSeconds": None,
    "hasHorse": False,
    "friends": [],
    "visited": ["town"],
}


def token(key: ec.EllipticCurvePrivateKey = KEY, kid: str = "k1", **changes: Any) -> str:
    claims = {
        "sub": str(uuid4()),
        "aud": "authenticated",
        "iss": ISSUER,
        "exp": datetime.now(UTC) + timedelta(hours=1),
        **changes,
    }
    kept = {name: value for name, value in claims.items() if value is not None}
    return jwt.encode(kept, key, algorithm="ES256", headers={"kid": kid})


def identity(requests: list[httpx.Request] | None = None) -> SupabaseIdentity:
    public = json.loads(ECAlgorithm.to_jwk(KEY.public_key()))

    def answer(request: httpx.Request) -> httpx.Response:
        if requests is not None:
            requests.append(request)
        return httpx.Response(200, json={"keys": [{**public, "kid": "k1", "alg": "ES256"}]})

    return SupabaseIdentity(httpx.AsyncClient(transport=httpx.MockTransport(answer)), PROJECT)


async def test_a_real_login_is_recognised_and_keys_are_fetched_once() -> None:
    requests: list[httpx.Request] = []
    checker = identity(requests)
    player = str(uuid4())
    assert await checker.player_id(token(sub=player)) == player
    await checker.player_id(token())
    assert [str(r.url) for r in requests] == [f"{ISSUER}/.well-known/jwks.json"]


@pytest.mark.parametrize(
    "bad",
    [
        "",
        "nonsense",
        token(OTHER_KEY),
        token(kid="unknown"),
        token(exp=datetime.now(UTC) - timedelta(minutes=1)),
        token(aud="anon"),
        token(iss="https://evil.supabase.co/auth/v1"),
        token(sub=None),
        token(exp=None),
        token(is_anonymous=True),
        jwt.encode(
            {"sub": "x", "aud": "authenticated", "iss": ISSUER}, "s" * 32, algorithm="HS256"
        ),
        jwt.encode({"sub": "x", "aud": "authenticated", "iss": ISSUER}, "", algorithm="none"),
    ],
)
async def test_forged_expired_and_foreign_logins_are_refused(bad: str) -> None:
    with pytest.raises(NotSignedInError):
        await identity().player_id(bad)


@pytest.fixture(params=["memory", "postgres"])
async def repository(request: pytest.FixtureRequest) -> AsyncGenerator[SaveRepository]:
    if request.param == "memory":
        yield MemorySaves()
        return
    if not DATABASE:
        pytest.skip("PERSUADLE_TEST_DATABASE_URL is not set")
    engine = create_async_engine(DATABASE)
    async with engine.begin() as connection:
        await connection.run_sync(metadata.create_all)
        await connection.execute(delete(saves))
    yield PostgresSaves(engine)
    await engine.dispose()


async def test_saves_belong_to_one_player_and_can_be_deleted(repository: SaveRepository) -> None:
    mine, yours = str(uuid4()), str(uuid4())
    assert await repository.load(mine) is None
    await repository.store(mine, ADVENTURER, 0, NOW)
    saved = await repository.load(mine)
    assert saved is not None and (saved.revision, saved.adventurer) == (1, ADVENTURER)
    assert await repository.load(yours) is None
    await repository.delete(mine)
    assert await repository.load(mine) is None


async def test_two_devices_cannot_overwrite_each_other(repository: SaveRepository) -> None:
    player = str(uuid4())
    await repository.store(player, ADVENTURER, 0, NOW)
    attempts = [repository.store(player, {**ADVENTURER, "ore": n}, 1, NOW) for n in range(8)]
    results = await asyncio.gather(*attempts, return_exceptions=True)
    assert sum(isinstance(result, StaleSaveError) for result in results) == 7
    with pytest.raises(StaleSaveError):
        await repository.store(player, ADVENTURER, 0, NOW)


async def test_progress_must_be_possible() -> None:
    clock = [NOW]
    progress = Progress(MemorySaves(), now=lambda: clock[0])
    await progress.store("p", ADVENTURER, 0)
    clock[0] += timedelta(seconds=10)
    await progress.store("p", {**ADVENTURER, "xp": 200}, 1)
    for cheat in ({"xp": 99999}, {"gold": 99999}, {"xp": 5}, {"questsDone": 0}):
        with pytest.raises(ImpossibleSaveError):
            await progress.store("p", {**ADVENTURER, "xp": 200, **cheat}, 2)


@pytest.fixture
def client() -> Iterator[TestClient]:
    settings = Settings(_env_file=None, llms=[], supabase_url=PROJECT)  # pyright: ignore
    with TestClient(create_app(settings)) as client:
        app = client.app
        assert isinstance(app, FastAPI)
        app.state.game = replace(app.state.game, identity=identity())
        yield client


def test_save_and_load_over_the_api(client: TestClient) -> None:
    mine = {"authorization": f"Bearer {token()}"}
    yours = {"authorization": f"Bearer {token()}"}
    assert client.get("/api/me/save", headers=mine).json() is None
    body = {"revision": 0, "adventurer": ADVENTURER}
    assert client.put("/api/me/save", json=body, headers=mine).json()["revision"] == 1
    assert client.put("/api/me/save", json=body, headers=mine).status_code == 409
    assert client.get("/api/me/save", headers=mine).json()["adventurer"] == ADVENTURER
    assert client.get("/api/me/save", headers=yours).json() is None
    assert client.delete("/api/me/save", headers=mine).status_code == 204
    assert client.get("/api/me/save", headers=mine).json() is None


@pytest.mark.parametrize("method", ["get", "put", "delete"])
def test_every_account_route_needs_a_login(client: TestClient, method: str) -> None:
    for headers in ({}, {"authorization": "Bearer nope"}, {"authorization": "Basic abc"}):
        assert client.request(method, "/api/me/save", headers=headers).status_code == 401


@pytest.mark.parametrize(
    "change",
    [{"gold": -1}, {"blade": 99}, {"name": "x" * 17}, {"look": "admin"}, {"xp": "9"}, {"extra": 1}],
)
def test_malformed_saves_are_refused(client: TestClient, change: dict[str, object]) -> None:
    body = {"revision": 0, "adventurer": {**ADVENTURER, **change}}
    headers = {"authorization": f"Bearer {token()}"}
    assert client.put("/api/me/save", json=body, headers=headers).status_code == 422


def test_accounts_stay_off_until_configured() -> None:
    with TestClient(create_app(Settings(_env_file=None))) as client:  # pyright: ignore
        assert client.get("/api/me/save", headers={"authorization": "x"}).status_code == 503
