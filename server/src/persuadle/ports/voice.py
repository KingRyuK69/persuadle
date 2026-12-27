from typing import Protocol


class Voice(Protocol):
    @property
    def name(self) -> str:
        """Return the configured name, used in logs."""
        ...

    async def speak(self, text: str) -> bytes:
        """Return the line as MP3. Raises ProviderUnavailableError or ProviderRejectedError."""
        ...
