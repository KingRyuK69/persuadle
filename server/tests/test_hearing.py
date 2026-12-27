import httpx
import pytest
from fastapi.testclient import TestClient
from pydantic import SecretStr

from persuadle.adapters.hearing.deepgram import DeepgramHearing
from persuadle.config import HearingSettings, Settings
from persuadle.domain.errors import ProviderRejectedError, ProviderUnavailableError
from persuadle.entrypoints.api import MAX_RECORDING_BYTES, create_app

SETTINGS = HearingSettings(api_key=SecretStr("very-secret"))
HEARD = {"results": {"channels": [{"alternatives": [{"transcript": "hello there"}]}]}}
WEBM = {"content-type": "audio/webm;codecs=opus"}


def hearing(answer: httpx.Response, seen: list[httpx.Request] | None = None) -> DeepgramHearing:
    def handle(request: httpx.Request) -> httpx.Response:
        if seen is not None:
            seen.append(request)
        return answer

    return DeepgramHearing(httpx.AsyncClient(transport=httpx.MockTransport(handle)), SETTINGS)


async def test_a_recording_becomes_words() -> None:
    seen: list[httpx.Request] = []
    words = await hearing(httpx.Response(200, json=HEARD), seen).transcribe(b"sound", "audio/webm")
    assert words == "hello there"
    assert seen[0].content == b"sound"
    assert seen[0].headers["authorization"] == "Token very-secret"
    assert seen[0].headers["content-type"] == "audio/webm"


@pytest.mark.parametrize(
    ("answer", "error"),
    [
        (httpx.Response(429), ProviderUnavailableError),
        (httpx.Response(503), ProviderUnavailableError),
        (httpx.Response(401), ProviderRejectedError),
        (httpx.Response(200, json={}), ProviderRejectedError),
    ],
)
async def test_failures_become_domain_errors(
    answer: httpx.Response, error: type[Exception]
) -> None:
    with pytest.raises(error):
        await hearing(answer).transcribe(b"sound", "audio/webm")


def test_the_game_says_when_it_cannot_listen() -> None:
    with TestClient(create_app(Settings(_env_file=None))) as client:  # pyright: ignore[reportCallIssue]
        assert client.get("/api/health").json() == {"status": "ok", "hearing": False}
        assert client.post("/api/hear", content=b"sound", headers=WEBM).status_code == 503


def test_only_short_recordings_are_accepted_and_each_is_counted() -> None:
    settings = Settings(_env_file=None, hearing=SETTINGS, recordings_per_player=1)  # pyright: ignore[reportCallIssue]
    with TestClient(create_app(settings)) as client:
        client.app.state.game.hearing = None  # pyright: ignore
        assert client.post("/api/hear", content=b"x", headers=WEBM).status_code == 503
        client.app.state.game.hearing = hearing(httpx.Response(200, json=HEARD))  # pyright: ignore
        assert client.get("/api/health").json()["hearing"] is True
        page = {"content-type": "text/html"}
        assert client.post("/api/hear", content=b"x", headers=page).status_code == 415
        long = b"x" * (MAX_RECORDING_BYTES + 1)
        assert client.post("/api/hear", content=long, headers=WEBM).status_code == 413
        assert client.post("/api/hear", content=b"x", headers=WEBM).json() == {
            "text": "hello there"
        }
        assert client.post("/api/hear", content=b"x", headers=WEBM).status_code == 429
