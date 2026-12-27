import asyncio
from collections.abc import AsyncGenerator, Sequence

from persuadle.domain.models import Message


class FakeLLM:
    def __init__(
        self,
        chunks: Sequence[str] = (),
        *,
        name: str = "fake",
        error: Exception | None = None,
        delay: float = 0,
    ) -> None:
        self.name = name
        self.requests: list[Sequence[Message]] = []
        self._chunks = chunks
        self._error = error
        self._delay = delay

    async def stream(self, messages: Sequence[Message]) -> AsyncGenerator[str]:
        self.requests.append(messages)
        await asyncio.sleep(self._delay)
        for chunk in self._chunks:
            yield chunk
        if self._error:
            raise self._error


class FakeVoice:
    def __init__(self, audio: bytes = b"", *, error: Exception | None = None) -> None:
        self.name = "fake"
        self._audio = audio
        self._error = error

    async def speak(self, text: str) -> bytes:
        if self._error:
            raise self._error
        return self._audio
