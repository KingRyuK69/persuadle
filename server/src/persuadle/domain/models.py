from dataclasses import dataclass
from enum import StrEnum
from typing import Literal

MAX_TRUST = 100


class Mood(StrEnum):
    WARY = "wary"
    ANGRY = "angry"
    SAD = "sad"
    CURIOUS = "curious"
    WARM = "warm"


@dataclass(frozen=True, slots=True)
class Message:
    role: Literal["system", "user", "assistant"]
    content: str


@dataclass(frozen=True, slots=True)
class ScriptedTurn:
    mood: Mood
    delta: int
    line: str


@dataclass(frozen=True, slots=True)
class Scene:
    id: str
    name: str
    opening_line: str
    starting_trust: int
    persona: str
    secret: str
    until_won: str
    wins_trust: str
    loses_trust: str
    freed_line: str
    fallback_turns: tuple[ScriptedTurn, ...]


@dataclass(frozen=True, slots=True)
class Exchange:
    player: str
    character: str


@dataclass(frozen=True, slots=True)
class Reaction:
    mood: Mood
    trust: int

    @property
    def freed(self) -> bool:
        return self.trust >= MAX_TRUST


@dataclass(frozen=True, slots=True)
class Speech:
    text: str


@dataclass(frozen=True, slots=True)
class Finished:
    source: str


ConversationEvent = Reaction | Speech | Finished
