import re
from dataclasses import dataclass

from persuadle.domain.models import MAX_TRUST, Mood

MAX_TRUST_CHANGE = 20
MAX_TAG_LENGTH = 40
_TAG = re.compile(r"\s*\[\s*([a-zA-Z]+)\s*\|\s*([+-]?\d{1,4})\s*\]\s*")


@dataclass(frozen=True, slots=True)
class Tag:
    mood: Mood
    delta: int


def next_trust(trust: int, delta: int) -> int:
    """Move trust by at most one turn's allowance, whatever the model asked for."""
    allowed = max(-MAX_TRUST_CHANGE, min(MAX_TRUST_CHANGE, delta))
    return max(0, min(MAX_TRUST, trust + allowed))


class TagReader:
    """Splits a streamed reply such as "[wary|+8] Go away." into its tag and the spoken text."""

    def __init__(self) -> None:
        self._buffer = ""
        self._done = False
        self._started = False
        self.tag: Tag | None = None

    @property
    def done(self) -> bool:
        return self._done

    def feed(self, chunk: str) -> str:
        """Return the text that is safe to speak so far."""
        if self._done:
            return self._speakable(chunk)
        self._buffer += chunk
        if "]" not in self._buffer and self._may_become_tag():
            return ""
        return self.flush()

    def flush(self) -> str:
        """Stop waiting for a tag and return whatever is held back."""
        if self._done:
            return ""
        self._done = True
        match = _TAG.match(self._buffer)
        if match is None:
            return self._speakable(self._buffer)
        mood = match.group(1).lower()
        if mood in Mood:
            self.tag = Tag(Mood(mood), int(match.group(2)))
        return self._speakable(self._buffer[match.end() :])

    def _speakable(self, text: str) -> str:
        spoken = text if self._started else text.lstrip()
        self._started = self._started or bool(spoken)
        return spoken

    def _may_become_tag(self) -> bool:
        text = self._buffer.lstrip()
        return len(text) <= MAX_TAG_LENGTH and (not text or text.startswith("["))
