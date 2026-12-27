from collections.abc import Callable
from dataclasses import dataclass
from typing import Any

import httpx

from persuadle.config import VoiceSettings
from persuadle.domain.errors import ProviderRejectedError, ProviderUnavailableError

TOO_MANY_REQUESTS = 429
MP3_BIT_RATE = 64000


@dataclass(frozen=True, slots=True)
class SpeechRequest:
    url: str
    headers: dict[str, str]
    body: dict[str, Any]


def elevenlabs(settings: VoiceSettings, text: str) -> SpeechRequest:
    return SpeechRequest(
        url=f"https://api.elevenlabs.io/v1/text-to-speech/{settings.voice}?output_format=mp3_22050_32",
        headers={"xi-api-key": settings.api_key.get_secret_value()},
        body={"text": text, "model_id": settings.model or "eleven_flash_v2"},
    )


def deepgram(settings: VoiceSettings, text: str) -> SpeechRequest:
    return SpeechRequest(
        url=f"https://api.deepgram.com/v1/speak?model={settings.voice}&encoding=mp3",
        headers={"Authorization": f"Token {settings.api_key.get_secret_value()}"},
        body={"text": text},
    )


def cartesia(settings: VoiceSettings, text: str) -> SpeechRequest:
    return SpeechRequest(
        url="https://api.cartesia.ai/tts/bytes",
        headers={
            "Authorization": f"Bearer {settings.api_key.get_secret_value()}",
            "Cartesia-Version": "2025-04-16",
        },
        body={
            "model_id": settings.model or "sonic-3",
            "transcript": text,
            "voice": {"mode": "id", "id": settings.voice},
            "output_format": {"container": "mp3", "sample_rate": 24000, "bit_rate": MP3_BIT_RATE},
        },
    )


REQUESTS: dict[str, Callable[[VoiceSettings, str], SpeechRequest]] = {
    "elevenlabs": elevenlabs,
    "deepgram": deepgram,
    "cartesia": cartesia,
}


class HttpVoice:
    """A voice service that turns one POST request into MP3 bytes."""

    def __init__(self, client: httpx.AsyncClient, settings: VoiceSettings) -> None:
        self._client = client
        self._settings = settings

    @property
    def name(self) -> str:
        return self._settings.provider

    async def speak(self, text: str) -> bytes:
        request = REQUESTS[self._settings.provider](self._settings, text)
        try:
            response = await self._client.post(
                request.url,
                headers=request.headers,
                json=request.body,
                timeout=self._settings.timeout_seconds,
            )
        except httpx.TransportError as error:
            raise ProviderUnavailableError(f"{self.name}: {type(error).__name__}") from error
        if response.is_server_error or response.status_code == TOO_MANY_REQUESTS:
            raise ProviderUnavailableError(f"{self.name}: HTTP {response.status_code}")
        if response.is_error or not response.content:
            raise ProviderRejectedError(f"{self.name}: HTTP {response.status_code}")
        return response.content
