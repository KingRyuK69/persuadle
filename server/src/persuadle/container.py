import logging
from collections.abc import AsyncGenerator
from contextlib import asynccontextmanager
from dataclasses import dataclass

import httpx
from sqlalchemy.ext.asyncio import create_async_engine
from sqlalchemy.pool import NullPool

from persuadle.adapters.hearing.deepgram import DeepgramHearing
from persuadle.adapters.identity.supabase import SupabaseIdentity
from persuadle.adapters.llm.openai_compatible import OpenAICompatibleLLM
from persuadle.adapters.saves.memory import MemorySaves
from persuadle.adapters.saves.postgres import PostgresSaves
from persuadle.adapters.scene_files import SceneFiles
from persuadle.adapters.usage.memory import MemoryUsageLedger
from persuadle.adapters.usage.postgres import PostgresUsageLedger
from persuadle.adapters.voice.http_voices import HttpVoice
from persuadle.config import Settings
from persuadle.ports.hearing import Hearing
from persuadle.ports.identity import Identity
from persuadle.ports.llm import LLM
from persuadle.ports.saves import SaveRepository
from persuadle.ports.scenes import SceneRepository
from persuadle.ports.usage import UsageLedger
from persuadle.services.budget import Budget, Limits
from persuadle.services.conversation import Conversation
from persuadle.services.llm_chain import LLMChain
from persuadle.services.progress import Progress
from persuadle.services.voice_chain import VoiceChain

logger = logging.getLogger(__name__)


@asynccontextmanager
async def open_llms(settings: Settings) -> AsyncGenerator[list[LLM]]:
    async with httpx.AsyncClient() as client:
        yield [OpenAICompatibleLLM(client, llm) for llm in settings.llms]


def scenes(settings: Settings) -> SceneRepository:
    return SceneFiles(settings.story_dir)


def instructions(settings: Settings) -> str:
    return (settings.story_dir / "prompt.txt").read_text()


@dataclass(slots=True)
class Game:
    conversation: Conversation
    voices: VoiceChain
    hearing: Hearing | None
    budget: Budget
    identity: Identity | None
    progress: Progress | None


@asynccontextmanager
async def _open_stores(
    settings: Settings,
) -> AsyncGenerator[tuple[UsageLedger, SaveRepository | None]]:
    if settings.database_url is None:
        yield MemoryUsageLedger(), None if settings.hosted else MemorySaves()
        return
    engine = create_async_engine(
        settings.database_url.get_secret_value(),
        poolclass=NullPool,
        connect_args={"prepare_threshold": None},
    )
    try:
        yield PostgresUsageLedger(engine), PostgresSaves(engine)
    finally:
        await engine.dispose()


@asynccontextmanager
async def open_game(settings: Settings) -> AsyncGenerator[Game]:
    """Open everything the API needs. Paid services stay off when spending cannot be counted."""
    can_count_spending = settings.database_url is not None or not settings.hosted
    if not can_count_spending:
        logger.warning("paid_services_off reason=PERSUADLE_DATABASE_URL is not set")
    async with (
        open_llms(settings) as llms,
        _open_stores(settings) as (ledger, saves),
        httpx.AsyncClient() as client,
    ):
        voices = [HttpVoice(client, voice) for voice in settings.voices]
        yield Game(
            conversation=Conversation(
                scenes=scenes(settings),
                instructions=instructions(settings),
                llms=LLMChain(
                    llms if can_count_spending else [], settings.first_words_timeout_seconds
                ),
            ),
            voices=VoiceChain(voices if can_count_spending else []),
            hearing=DeepgramHearing(client, settings.hearing)
            if settings.hearing and can_count_spending
            else None,
            budget=Budget(
                ledger,
                Limits(
                    turns_per_player=settings.turns_per_player,
                    turns_per_day=settings.turns_per_day,
                    voice_characters_per_player=settings.voice_characters_per_player,
                    voice_characters_per_day=settings.voice_characters_per_day,
                    recordings_per_player=settings.recordings_per_player,
                    recordings_per_day=settings.recordings_per_day,
                ),
            ),
            identity=SupabaseIdentity(client, str(settings.supabase_url))
            if settings.supabase_url
            else None,
            progress=Progress(saves) if saves else None,
        )
