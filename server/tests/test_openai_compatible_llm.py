import json

import httpx
import pytest
from pydantic import HttpUrl, SecretStr

from persuadle.adapters.llm.openai_compatible import OpenAICompatibleLLM
from persuadle.config import LLMSettings
from persuadle.domain.errors import ProviderRejectedError, ProviderUnavailableError
from persuadle.domain.models import Message

SETTINGS = LLMSettings(
    name="test",
    base_url=HttpUrl("https://llm.test/v1"),
    model="small",
    api_key=SecretStr("key"),
    extra_headers={"X-Extra": SecretStr("yes")},
    extra_body={"reasoning": {"enabled": False}},
)


def event(content: str | None) -> str:
    return "data: " + json.dumps({"choices": [{"delta": {"content": content}}]}) + "\n\n"


async def collect(handler: httpx.MockTransport) -> list[str]:
    async with httpx.AsyncClient(transport=handler) as client:
        llm = OpenAICompatibleLLM(client, SETTINGS)
        return [text async for text in llm.stream([Message("user", "Hi")])]


async def test_streams_text_and_sends_the_configured_request() -> None:
    seen: list[httpx.Request] = []

    def handle(request: httpx.Request) -> httpx.Response:
        seen.append(request)
        body = ": keep-alive\n\n" + event(None) + event("Hel") + event("lo") + "data: [DONE]\n\n"
        return httpx.Response(200, text=body)

    assert await collect(httpx.MockTransport(handle)) == ["Hel", "lo"]
    assert str(seen[0].url) == "https://llm.test/v1/chat/completions"
    assert seen[0].headers["authorization"] == "Bearer key"
    assert seen[0].headers["x-extra"] == "yes"
    assert json.loads(seen[0].content)["reasoning"] == {"enabled": False}


@pytest.mark.parametrize(
    ("status", "error"),
    [
        (429, ProviderUnavailableError),
        (503, ProviderUnavailableError),
        (401, ProviderRejectedError),
    ],
)
async def test_http_errors_become_domain_errors(status: int, error: type[Exception]) -> None:
    with pytest.raises(error):
        await collect(httpx.MockTransport(lambda _: httpx.Response(status)))


@pytest.mark.parametrize("body", ["data: nonsense\n\n", "data: {}\n\n", "data: []\n\n"])
async def test_unreadable_stream_is_rejected(body: str) -> None:
    with pytest.raises(ProviderRejectedError):
        await collect(httpx.MockTransport(lambda _: httpx.Response(200, text=body)))


async def test_provider_error_inside_the_stream_is_unavailable() -> None:
    body = 'data: {"error": {"message": "overloaded"}}\n\n'
    with pytest.raises(ProviderUnavailableError):
        await collect(httpx.MockTransport(lambda _: httpx.Response(200, text=body)))


async def test_network_failure_is_unavailable() -> None:
    def fail(request: httpx.Request) -> httpx.Response:
        raise httpx.ConnectError("no route", request=request)

    with pytest.raises(ProviderUnavailableError):
        await collect(httpx.MockTransport(fail))
