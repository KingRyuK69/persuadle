import json
import logging
from collections.abc import AsyncGenerator, AsyncIterator
from contextlib import asynccontextmanager
from typing import Annotated, Any

from fastapi import Depends, FastAPI, HTTPException, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

from persuadle.config import Settings
from persuadle.container import Game, open_game
from persuadle.domain.errors import (
    ProviderRejectedError,
    ProviderUnavailableError,
    SceneNotFoundError,
)
from persuadle.domain.models import (
    MAX_TRUST,
    ConversationEvent,
    Exchange,
    Finished,
    Reaction,
    Scene,
    Speech,
)
from persuadle.entrypoints import accounts
from persuadle.entrypoints.signing import Signer

logger = logging.getLogger(__name__)

MAX_SPEECH_LENGTH = 400
MAX_EXCHANGES = 20
MAX_VOICED_LENGTH = 600
MAX_RECORDING_BYTES = 600_000

SpokenText = Annotated[str, Field(min_length=1, max_length=MAX_SPEECH_LENGTH)]


class ExchangeBody(BaseModel):
    player: SpokenText
    character: Annotated[str, Field(max_length=MAX_SPEECH_LENGTH * 2)]


class TalkRequest(BaseModel):
    said: SpokenText
    # shortcut: the browser reports its own trust, move it to the database before scores count
    trust: int = Field(ge=0, lt=MAX_TRUST)
    history: Annotated[list[ExchangeBody], Field(max_length=MAX_EXCHANGES)] = []


class SceneResponse(BaseModel):
    id: str
    name: str
    opening_line: str
    starting_trust: int


class VoiceRequest(BaseModel):
    text: Annotated[str, Field(min_length=1, max_length=MAX_VOICED_LENGTH)]
    signature: str


def get_game(request: Request) -> Game:
    return request.app.state.game


def get_signer(request: Request) -> Signer:
    return request.app.state.signer


GameDependency = Annotated[Game, Depends(get_game)]
SignerDependency = Annotated[Signer, Depends(get_signer)]


def get_player(request: Request, signer: SignerDependency) -> str:
    """Identify a player by a keyed hash, so no network address is ever stored."""
    forwarded = request.headers.get("x-real-ip") if request.app.state.hosted else None
    address = forwarded or (request.client.host if request.client else "unknown")
    return signer.sign("player", address)


PlayerDependency = Annotated[str, Depends(get_player)]


def get_scene(scene_id: str, game: GameDependency) -> Scene:
    try:
        return game.conversation.scene(scene_id)
    except SceneNotFoundError as error:
        raise HTTPException(404, "Unknown scene") from error


SceneDependency = Annotated[Scene, Depends(get_scene)]


def create_app(settings: Settings) -> FastAPI:
    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncGenerator[None]:
        async with open_game(settings) as game:
            app.state.game = game
            yield

    app = FastAPI(title="Persuadle", lifespan=lifespan)
    app.state.signer = Signer(settings.signing_key.get_secret_value())
    app.state.hosted = settings.hosted
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.allowed_origins,
        allow_methods=["GET", "POST", "PUT", "DELETE"],
        allow_headers=["authorization", "content-type"],
    )
    app.add_api_route("/api/health", health, methods=["GET"])
    app.add_api_route("/api/scenes/{scene_id}", describe_scene, methods=["GET"])
    app.add_api_route("/api/scenes/{scene_id}/talk", talk, methods=["POST"])
    app.add_api_route("/api/voice", voice, methods=["POST"], response_class=Response)
    app.add_api_route("/api/hear", hear, methods=["POST"])
    app.include_router(accounts.router)
    return app


async def health(game: GameDependency) -> dict[str, str | bool]:
    return {"status": "ok", "hearing": game.hearing is not None}


async def describe_scene(scene: SceneDependency) -> SceneResponse:
    return SceneResponse(
        id=scene.id,
        name=scene.name,
        opening_line=scene.opening_line,
        starting_trust=scene.starting_trust,
    )


async def talk(
    body: TalkRequest,
    scene: SceneDependency,
    game: GameDependency,
    signer: SignerDependency,
    player: PlayerDependency,
) -> StreamingResponse:
    history = [Exchange(e.player, e.character) for e in body.history]
    live = await game.budget.allow_turn(player)
    events = game.conversation.reply(scene, body.trust, history, body.said, live=live)
    sign = signer if game.voices.available else None
    return StreamingResponse(_as_lines(events, sign), media_type="application/x-ndjson")


async def voice(
    body: VoiceRequest, game: GameDependency, signer: SignerDependency, player: PlayerDependency
) -> Response:
    if not signer.matches("voice", body.text, body.signature):
        raise HTTPException(403, "This line was not written by the game")
    if not await game.budget.allow_voice(player, len(body.text)):
        raise HTTPException(429, "The voice limit for today is reached")
    try:
        audio = await game.voices.speak(body.text)
    except ProviderUnavailableError as error:
        raise HTTPException(503, "No voice is available") from error
    return Response(audio, media_type="audio/mpeg")


async def hear(request: Request, game: GameDependency, player: PlayerDependency) -> dict[str, str]:
    if game.hearing is None:
        raise HTTPException(503, "Listening is not switched on")
    media_type = request.headers.get("content-type", "")
    if not media_type.startswith("audio/"):
        raise HTTPException(415, "Send a recording")
    audio = await _read_recording(request)
    if not await game.budget.allow_recording(player):
        raise HTTPException(429, "The listening limit for today is reached")
    try:
        return {"text": await game.hearing.transcribe(audio, media_type)}
    except (ProviderUnavailableError, ProviderRejectedError) as error:
        logger.warning("hearing_failed error=%s", error)
        raise HTTPException(503, "Nobody could listen") from error


async def _read_recording(request: Request) -> bytes:
    audio = bytearray()
    async for chunk in request.stream():
        audio += chunk
        if len(audio) > MAX_RECORDING_BYTES:
            raise HTTPException(413, "That recording is too long")
    return bytes(audio)


async def _as_lines(
    events: AsyncGenerator[ConversationEvent], signer: Signer | None
) -> AsyncIterator[str]:
    async for event in events:
        yield json.dumps(_payload(event, signer)) + "\n"


def _payload(event: ConversationEvent, signer: Signer | None) -> dict[str, Any]:
    match event:
        case Reaction():
            return {
                "type": "reaction",
                "mood": event.mood,
                "trust": event.trust,
                "freed": event.freed,
            }
        case Speech():
            signature = signer.sign("voice", event.text) if signer else None
            return {"type": "speech", "text": event.text, "signature": signature}
        case Finished():
            return {"type": "finished", "source": event.source}
