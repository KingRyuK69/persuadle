from datetime import datetime
from typing import Any

from persuadle.domain.errors import StaleSaveError
from persuadle.domain.saves import Save


class MemorySaves:
    """Forgets everything on restart, so it suits one local server and tests."""

    def __init__(self) -> None:
        self._saves: dict[str, Save] = {}

    async def load(self, player: str) -> Save | None:
        return self._saves.get(player)

    async def store(
        self, player: str, adventurer: dict[str, Any], expected: int, now: datetime
    ) -> Save:
        current = self._saves.get(player)
        if (current.revision if current else 0) != expected:
            raise StaleSaveError
        self._saves[player] = Save(expected + 1, adventurer, now)
        return self._saves[player]

    async def delete(self, player: str) -> None:
        self._saves.pop(player, None)
