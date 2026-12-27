import json

import httpx
import pytest
from fakes import FakeVoice
from pydantic import SecretStr

from persuadle.adapters.voice.http_voices import REQUESTS, HttpVoice
from persuadle.config import VoiceSettings
from persuadle.domain.errors import ProviderRejectedError, ProviderUnavailableError
from persuadle.services.voice_chain import VoiceChain


def voice(provider: str, handler: httpx.MockTransport) -> HttpVoice:
    settings = VoiceSettings.model_validate({"provider": provider, "api_key": "k", "voice": "v1"})
    return HttpVoice(httpx.AsyncClient(transport=handler), settings)


@pytest.mark.parametrize("provider", REQUESTS)
async def test_every_provider_sends_the_line_and_key(provider: str) -> None:
    seen: list[httpx.Request] = []

    def handle(request: httpx.Request) -> httpx.Response:
        seen.append(request)
        return httpx.Response(200, content=b"mp3")

    assert await voice(provider, httpx.MockTransport(handle)).speak("Hello") == b"mp3"
    assert "Hello" in json.loads(seen[0].content).values()
    assert "k" in " ".join(seen[0].headers.values()).split() or "k" in seen[0].headers.values()
    assert "v1" in str(seen[0].url) + seen[0].content.decode()


@pytest.mark.parametrize(
    ("status", "error"),
    [
        (429, ProviderUnavailableError),
        (500, ProviderUnavailableError),
        (401, ProviderRejectedError),
    ],
)
async def test_http_errors_become_domain_errors(status: int, error: type[Exception]) -> None:
    with pytest.raises(error):
        await voice("deepgram", httpx.MockTransport(lambda _: httpx.Response(status))).speak("Hi")


async def test_next_voice_speaks_when_one_fails() -> None:
    broken = FakeVoice(error=ProviderRejectedError("no credit left"))
    assert await VoiceChain([broken, FakeVoice(b"ok")]).speak("Hi") == b"ok"
    with pytest.raises(ProviderUnavailableError):
        await VoiceChain([broken]).speak("Hi")


def test_keys_are_hidden_when_printed() -> None:
    settings = VoiceSettings(provider="cartesia", api_key=SecretStr("very-secret"), voice="v")
    assert "very-secret" not in repr(settings)
