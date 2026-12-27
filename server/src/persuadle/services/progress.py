from collections.abc import Callable
from datetime import UTC, datetime
from typing import Any

from persuadle.domain.errors import ImpossibleSaveError, StaleSaveError
from persuadle.domain.saves import Save, is_possible_gain
from persuadle.ports.saves import SaveRepository


def _now() -> datetime:
    return datetime.now(UTC)


class Progress:
    """Keeps each player's adventure safe across devices."""

    def __init__(self, saves: SaveRepository, now: Callable[[], datetime] = _now) -> None:
        self._saves = saves
        self._now = now

    async def load(self, player: str) -> Save | None:
        """Return the player's save, or None when there is none."""
        return await self._saves.load(player)

    async def store(self, player: str, adventurer: dict[str, Any], expected: int) -> Save:
        """Write the next revision. Raises StaleSaveError or ImpossibleSaveError."""
        now = self._now()
        if expected > 0:
            current = await self._saves.load(player)
            if current is None or current.revision != expected:
                raise StaleSaveError
            if not is_possible_gain(current, adventurer, now):
                raise ImpossibleSaveError
        return await self._saves.store(player, adventurer, expected, now)

    async def delete(self, player: str) -> None:
        """Remove everything stored for the player."""
        await self._saves.delete(player)
