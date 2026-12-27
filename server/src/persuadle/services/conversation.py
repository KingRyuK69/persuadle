from collections.abc import AsyncGenerator, Sequence
from contextlib import aclosing

from persuadle.domain.errors import ProviderUnavailableError
from persuadle.domain.models import (
    ConversationEvent,
    Exchange,
    Finished,
    Mood,
    Reaction,
    Scene,
    Speech,
)
from persuadle.domain.rules import TagReader, next_trust
from persuadle.domain.sentences import SentenceSplitter
from persuadle.ports.scenes import SceneRepository
from persuadle.services.llm_chain import LLMChain
from persuadle.services.prompt import build_messages

SCRIPTED = "scripted"


class Conversation:
    def __init__(self, scenes: SceneRepository, instructions: str, llms: LLMChain) -> None:
        self._scenes = scenes
        self._instructions = instructions
        self._llms = llms

    def scene(self, scene_id: str) -> Scene:
        """Return one scene. Raises SceneNotFoundError."""
        return self._scenes.get(scene_id)

    async def reply(
        self, scene: Scene, trust: int, history: Sequence[Exchange], said: str, *, live: bool
    ) -> AsyncGenerator[ConversationEvent]:
        """Yield the reaction, then each sentence, then how the reply was made."""
        if not live:
            for event in _scripted(scene, trust, len(history)):
                yield event
            return
        reader = TagReader()
        sentences = SentenceSplitter()
        source = SCRIPTED
        reacted = False
        try:
            messages = build_messages(self._instructions, scene, trust, history, said)
            async with aclosing(self._llms.stream(messages)) as reply:
                async for name, chunk in reply:
                    source = name
                    text = reader.feed(chunk)
                    if reader.done and not reacted:
                        reacted = True
                        reaction = _reaction(reader, trust)
                        yield reaction
                        if reaction.freed:
                            yield Speech(scene.freed_line)
                            yield Finished(source)
                            return
                    for sentence in sentences.feed(text):
                        yield Speech(sentence)
        except ProviderUnavailableError:
            for event in _scripted(scene, trust, len(history)):
                yield event
            return
        if not reacted:
            held_back = reader.flush()
            yield _reaction(reader, trust)
            for sentence in sentences.feed(held_back):
                yield Speech(sentence)
        for sentence in sentences.finish():
            yield Speech(sentence)
        yield Finished(source)


def _reaction(reader: TagReader, trust: int) -> Reaction:
    if reader.tag is None:
        return Reaction(Mood.WARY, trust)
    return Reaction(reader.tag.mood, next_trust(trust, reader.tag.delta))


def _scripted(scene: Scene, trust: int, turn: int) -> list[ConversationEvent]:
    script = scene.fallback_turns[min(turn, len(scene.fallback_turns) - 1)]
    reaction = Reaction(script.mood, next_trust(trust, script.delta))
    line = scene.freed_line if reaction.freed else script.line
    return [reaction, Speech(line), Finished(SCRIPTED)]
