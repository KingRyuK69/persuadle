import re
from collections.abc import Iterator

_SENTENCE = re.compile(r"\s*(.+?[.!?…][\"')\]]*)\s+", re.DOTALL)


class SentenceSplitter:
    """Collects streamed text and hands back each sentence as soon as it is complete."""

    def __init__(self) -> None:
        self._held = ""

    def feed(self, text: str) -> Iterator[str]:
        self._held += text
        while match := _SENTENCE.match(self._held):
            self._held = self._held[match.end() :]
            yield match.group(1)

    def finish(self) -> Iterator[str]:
        rest = self._held.strip()
        self._held = ""
        if rest:
            yield rest
