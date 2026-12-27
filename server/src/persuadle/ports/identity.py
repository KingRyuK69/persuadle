from typing import Protocol


class Identity(Protocol):
    async def player_id(self, token: str) -> str:
        """Return who a login belongs to. Raises NotSignedInError or ProviderUnavailableError."""
        ...
