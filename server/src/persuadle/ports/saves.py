from datetime import datetime
from typing import Any, Protocol

from persuadle.domain.saves import Save


class SaveRepository(Protocol):
    async def load(self, player: str) -> Save | None:
        """Return the player's save, or None when there is none."""
        ...

    async def store(
        self, player: str, adventurer: dict[str, Any], expected: int, now: datetime
    ) -> Save:
        """Write only if the stored revision is the expected one. Raises StaleSaveError."""
        ...

    async def delete(self, player: str) -> None:
        """Remove everything stored for the player."""
        ...
