import pytest

from persuadle.domain.models import Mood
from persuadle.domain.rules import MAX_TRUST_CHANGE, Tag, TagReader, next_trust


@pytest.mark.parametrize(
    ("trust", "delta", "expected"),
    [(20, 8, 28), (20, 9999, 20 + MAX_TRUST_CHANGE), (10, -50, 0), (95, 20, 100), (0, -5, 0)],
)
def test_trust_moves_within_limits(trust: int, delta: int, expected: int) -> None:
    assert next_trust(trust, delta) == expected


@pytest.mark.parametrize("size", [1, 3, 200])
def test_tag_is_split_from_speech_at_any_chunk_size(size: int) -> None:
    reply = "[Sad|-4] Leave the [old] lantern."
    reader = TagReader()
    spoken = "".join(reader.feed(reply[i : i + size]) for i in range(0, len(reply), size))
    assert reader.tag == Tag(Mood.SAD, -4)
    assert spoken + reader.flush() == "Leave the [old] lantern."


@pytest.mark.parametrize(
    ("reply", "spoken"),
    [
        ("Just words.", "Just words."),
        ("[furious|+3] Go.", "Go."),
        ("[wary", "[wary"),
        ("[" + "x" * 60, "[" + "x" * 60),
    ],
)
def test_bad_tags_change_nothing(reply: str, spoken: str) -> None:
    reader = TagReader()
    assert reader.feed(reply) + reader.flush() == spoken
    assert reader.tag is None
