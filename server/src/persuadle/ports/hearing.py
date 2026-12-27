from typing import Protocol


class Hearing(Protocol):
    async def transcribe(self, audio: bytes, media_type: str) -> str:
        """Return the words. Raises ProviderUnavailableError or ProviderRejectedError."""
        ...
