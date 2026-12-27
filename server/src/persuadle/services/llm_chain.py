import asyncio
import logging
from collections.abc import AsyncGenerator, Sequence
from contextlib import aclosing

from persuadle.domain.errors import (
    PersuadleError,
    ProviderRejectedError,
    ProviderUnavailableError,
)
from persuadle.domain.models import Message
from persuadle.ports.llm import LLM

logger = logging.getLogger(__name__)


class LLMChain:
    """Tries each LLM in order until one starts to answer in time."""

    def __init__(self, llms: Sequence[LLM], first_words_timeout: float) -> None:
        self._llms = llms
        self._first_words_timeout = first_words_timeout

    async def stream(self, messages: Sequence[Message]) -> AsyncGenerator[tuple[str, str]]:
        """Yield (llm name, text). Raises ProviderUnavailableError when none answers."""
        for llm in self._llms:
            async with aclosing(llm.stream(messages)) as reply:
                try:
                    async with asyncio.timeout(self._first_words_timeout):
                        first = await anext(reply)
                except (PersuadleError, TimeoutError, StopAsyncIteration) as error:
                    logger.warning("llm_failed name=%s error=%s", llm.name, type(error).__name__)
                    continue
                yield llm.name, first
                try:
                    async for text in reply:
                        yield llm.name, text
                except (ProviderUnavailableError, ProviderRejectedError) as error:
                    logger.warning("llm_cut_off name=%s error=%s", llm.name, type(error).__name__)
                return
        raise ProviderUnavailableError("No LLM answered")
