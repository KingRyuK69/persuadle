from collections.abc import Sequence

from persuadle.domain.models import Exchange, Message, Mood, Scene
from persuadle.domain.rules import MAX_TRUST_CHANGE


def build_messages(
    instructions: str, scene: Scene, trust: int, history: Sequence[Exchange], said: str
) -> list[Message]:
    system = instructions.format(
        name=scene.name,
        persona=scene.persona,
        secret=scene.secret,
        until_won=scene.until_won,
        wins_trust=scene.wins_trust,
        loses_trust=scene.loses_trust,
        trust=trust,
        moods=", ".join(Mood),
        limit=MAX_TRUST_CHANGE,
    )
    messages = [Message("system", system), Message("assistant", scene.opening_line)]
    for exchange in history:
        messages.append(Message("user", exchange.player))
        messages.append(Message("assistant", exchange.character))
    messages.append(Message("user", said))
    return messages
