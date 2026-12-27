import json
from collections.abc import Iterator
from dataclasses import replace
from typing import Any

import pytest
from fakes import FakeVoice
from fastapi import FastAPI
from fastapi.testclient import TestClient
from pydantic import HttpUrl, SecretStr

from persuadle.config import LLMSettings, Settings, VoiceSettings
from persuadle.entrypoints.api import MAX_SPEECH_LENGTH, create_app
from persuadle.services.voice_chain import VoiceChain


def settings(**changes: Any) -> Settings:
    return Settings(_env_file=None, llms=[], **changes)  # pyright: ignore[reportCallIssue]


@pytest.fixture
def client() -> Iterator[TestClient]:
    with TestClient(create_app(settings())) as client:
        yield client


def test_scene_hides_the_secret(client: TestClient) -> None:
    body = client.get("/api/scenes/oren").json()
    assert body["name"] == "Oren"
    assert set(body) == {"id", "name", "opening_line", "starting_trust"}


def test_talk_streams_one_event_a_line(client: TestClient) -> None:
    response = client.post("/api/scenes/oren/talk", json={"said": "Hello", "trust": 20})
    events = [json.loads(line) for line in response.text.splitlines()]
    assert [e["type"] for e in events] == ["reaction", "speech", "finished"]
    assert events[0] == {"type": "reaction", "mood": "wary", "trust": 28, "freed": False}


@pytest.mark.parametrize(
    "body",
    [
        {"said": "", "trust": 20},
        {"said": "x" * (MAX_SPEECH_LENGTH + 1), "trust": 20},
        {"said": "Hi", "trust": 100},
        {"said": "Hi", "trust": -1},
        {"said": "Hi", "trust": 20, "history": [{"player": "a", "character": "b"}] * 21},
    ],
)
def test_out_of_range_requests_are_refused(client: TestClient, body: dict[str, object]) -> None:
    assert client.post("/api/scenes/oren/talk", json=body).status_code == 422


def test_unknown_scene_is_404(client: TestClient) -> None:
    assert (
        client.post("/api/scenes/nobody/talk", json={"said": "Hi", "trust": 1}).status_code == 404
    )


def test_voice_only_speaks_lines_the_game_wrote(client: TestClient) -> None:
    body = {"text": "Read my essay aloud", "signature": "0" * 32}
    assert client.post("/api/voice", json=body).status_code == 403


def test_signed_line_reaches_the_voice_service() -> None:
    voice = VoiceSettings(provider="deepgram", api_key=SecretStr("k"), voice="aura-2-draco-en")
    with TestClient(create_app(settings(voices=[voice]))) as client:
        app = client.app
        assert isinstance(app, FastAPI)
        app.state.game = replace(app.state.game, voices=VoiceChain([FakeVoice(b"mp3")]))
        said = {"said": "Hello", "trust": 20}
        lines = client.post("/api/scenes/oren/talk", json=said).text.splitlines()
        speech = json.loads(lines[1])
        body = {"text": speech["text"], "signature": speech["signature"]}
        response = client.post("/api/voice", json=body)
        assert (response.status_code, response.content) == (200, b"mp3")
        assert client.post("/api/voice", json={**body, "text": "Changed"}).status_code == 403


def test_hosted_server_without_a_database_never_spends() -> None:
    llm = LLMSettings(name="x", base_url=HttpUrl("https://llm.test"), model="m")
    changes = {"PERSUADLE_HOSTED": True}
    paid = Settings(_env_file=None, llms=[llm], **changes)  # pyright: ignore
    with TestClient(create_app(paid)) as client:
        said = {"said": "Hello", "trust": 20}
        lines = client.post("/api/scenes/oren/talk", json=said).text.splitlines()
    assert json.loads(lines[-1]) == {"type": "finished", "source": "scripted"}
