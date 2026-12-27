import logging
from dataclasses import dataclass
from datetime import UTC, date, datetime

from persuadle.domain.errors import ProviderUnavailableError
from persuadle.ports.usage import UsageLedger

logger = logging.getLogger(__name__)


@dataclass(frozen=True, slots=True)
class Limits:
    turns_per_player: int
    turns_per_day: int
    voice_characters_per_player: int
    voice_characters_per_day: int
    recordings_per_player: int
    recordings_per_day: int


class Budget:
    """Decides whether a player may use a paid service now. Says no when it cannot be sure."""

    def __init__(self, ledger: UsageLedger, limits: Limits) -> None:
        self._ledger = ledger
        self._limits = limits

    async def allow_turn(self, player: str) -> bool:
        """Count one live reply against the player's and the whole game's daily limits."""
        limits = self._limits
        return await self._allow("turns", player, 1, limits.turns_per_player, limits.turns_per_day)

    async def allow_voice(self, player: str, characters: int) -> bool:
        """Count spoken characters against the player's and the whole game's daily limits."""
        limits = self._limits
        return await self._allow(
            "voice",
            player,
            characters,
            limits.voice_characters_per_player,
            limits.voice_characters_per_day,
        )

    async def allow_recording(self, player: str) -> bool:
        """Count one recording against the player's and the whole game's daily limits."""
        limits = self._limits
        return await self._allow(
            "hearing", player, 1, limits.recordings_per_player, limits.recordings_per_day
        )

    async def _allow(
        self, kind: str, player: str, amount: int, player_limit: int, day_limit: int
    ) -> bool:
        day = _today()
        try:
            return await self._ledger.take(
                f"{kind}:{player}", day, amount, player_limit
            ) and await self._ledger.take(f"{kind}:everyone", day, amount, day_limit)
        except ProviderUnavailableError as error:
            logger.warning("budget_unavailable error=%s", error)
            return False


def _today() -> date:
    return datetime.now(UTC).date()
