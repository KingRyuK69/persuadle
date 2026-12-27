from dataclasses import dataclass
from datetime import datetime
from typing import Any

BURST_XP = 400
BURST_GLIMS = 500
XP_PER_SECOND = 6
GLIMS_PER_SECOND = 6


@dataclass(frozen=True, slots=True)
class Save:
    revision: int
    adventurer: dict[str, Any]
    updated_at: datetime


def is_possible_gain(before: Save, after: dict[str, Any], now: datetime) -> bool:
    """Tell honest play from an edited save: nobody can earn faster than the game pays."""
    seconds = max(0.0, (now - before.updated_at).total_seconds())
    xp = after["xp"] - before.adventurer["xp"]
    glims = after["gold"] - before.adventurer["gold"]
    return (
        0 <= xp <= BURST_XP + XP_PER_SECOND * seconds
        and glims <= BURST_GLIMS + GLIMS_PER_SECOND * seconds
        and after["questsDone"] >= before.adventurer["questsDone"]
    )
