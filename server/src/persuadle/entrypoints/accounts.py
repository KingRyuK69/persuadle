from typing import Annotated, Any, Literal

from fastapi import APIRouter, Depends, Header, HTTPException, Request, Response
from pydantic import BaseModel, ConfigDict, Field

from persuadle.container import Game
from persuadle.domain.errors import (
    ImpossibleSaveError,
    NotSignedInError,
    ProviderUnavailableError,
    StaleSaveError,
)
from persuadle.domain.saves import Save
from persuadle.services.progress import Progress

BEARER = "bearer "
LARGEST_COUNT = 10_000_000
Count = Annotated[int, Field(ge=0, le=LARGEST_COUNT)]
ShortText = Annotated[str, Field(max_length=24)]


class Adventurer(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)

    version: Literal[3]
    name: Annotated[str, Field(min_length=1, max_length=16)]
    look: Literal["wren", "kai", "suri", "ash"]
    xp: Count
    gold: Count
    ore: Count
    blade: Annotated[int, Field(ge=1, le=6)]
    questsDone: Count  # noqa: N815
    progress: Count
    bestRaceSeconds: Annotated[float, Field(gt=0, le=3600)] | None  # noqa: N815
    hasHorse: bool  # noqa: N815
    friends: Annotated[list[ShortText], Field(max_length=100)]
    visited: Annotated[list[ShortText], Field(max_length=200)]


class SaveBody(BaseModel):
    revision: Count
    adventurer: Adventurer


class SaveResponse(BaseModel):
    revision: int
    adventurer: dict[str, Any]


def _respond(save: Save) -> SaveResponse:
    return SaveResponse(revision=save.revision, adventurer=save.adventurer)


async def get_account(
    request: Request, authorization: Annotated[str, Header(max_length=8192)] = ""
) -> str:
    game: Game = request.app.state.game
    if game.identity is None or game.progress is None:
        raise HTTPException(503, "Accounts are not switched on")
    if not authorization.lower().startswith(BEARER):
        raise HTTPException(401, "Sign in first")
    try:
        return await game.identity.player_id(authorization[len(BEARER) :])
    except NotSignedInError as error:
        raise HTTPException(401, "Sign in again") from error
    except ProviderUnavailableError as error:
        raise HTTPException(503, "Sign-in is unavailable right now") from error


def get_progress(request: Request) -> Progress:
    progress: Progress | None = request.app.state.game.progress
    if progress is None:
        raise HTTPException(503, "Accounts are not switched on")
    return progress


Account = Annotated[str, Depends(get_account)]
ProgressDependency = Annotated[Progress, Depends(get_progress)]
router = APIRouter(prefix="/api/me")


@router.get("/save")
async def load_save(account: Account, progress: ProgressDependency) -> SaveResponse | None:
    try:
        save = await progress.load(account)
    except ProviderUnavailableError as error:
        raise HTTPException(503, "Saves are unavailable right now") from error
    return _respond(save) if save else None


@router.put("/save")
async def store_save(
    body: SaveBody, account: Account, progress: ProgressDependency
) -> SaveResponse:
    try:
        adventurer = body.adventurer.model_dump()
        return _respond(await progress.store(account, adventurer, body.revision))
    except StaleSaveError as error:
        raise HTTPException(409, "A newer save exists") from error
    except ImpossibleSaveError as error:
        raise HTTPException(422, "This progress is not possible") from error
    except ProviderUnavailableError as error:
        raise HTTPException(503, "Saves are unavailable right now") from error


@router.delete("/save", status_code=204)
async def delete_save(account: Account, progress: ProgressDependency) -> Response:
    try:
        await progress.delete(account)
    except ProviderUnavailableError as error:
        raise HTTPException(503, "Saves are unavailable right now") from error
    return Response(status_code=204)
