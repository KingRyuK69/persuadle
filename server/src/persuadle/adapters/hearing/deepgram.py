import httpx
from pydantic import BaseModel, ValidationError

from persuadle.config import HearingSettings
from persuadle.domain.errors import ProviderRejectedError, ProviderUnavailableError

URL = "https://api.deepgram.com/v1/listen"
TOO_MANY_REQUESTS = 429


class _Alternative(BaseModel):
    transcript: str


class _Channel(BaseModel):
    alternatives: list[_Alternative]


class _Results(BaseModel):
    channels: list[_Channel]


class _Answer(BaseModel):
    results: _Results


class DeepgramHearing:
    """Turns a short recording into words with Deepgram."""

    def __init__(self, client: httpx.AsyncClient, settings: HearingSettings) -> None:
        self._client = client
        self._settings = settings

    async def transcribe(self, audio: bytes, media_type: str) -> str:
        key = self._settings.api_key.get_secret_value()
        try:
            response = await self._client.post(
                URL,
                params={"model": self._settings.model, "smart_format": "true"},
                headers={"Authorization": f"Token {key}", "Content-Type": media_type},
                content=audio,
                timeout=self._settings.timeout_seconds,
            )
        except httpx.TransportError as error:
            raise ProviderUnavailableError(f"deepgram: {type(error).__name__}") from error
        if response.is_server_error or response.status_code == TOO_MANY_REQUESTS:
            raise ProviderUnavailableError(f"deepgram: HTTP {response.status_code}")
        if response.is_error:
            raise ProviderRejectedError(f"deepgram: HTTP {response.status_code}")
        try:
            channels = _Answer.model_validate_json(response.content).results.channels
        except ValidationError as error:
            raise ProviderRejectedError("deepgram: unreadable answer") from error
        return " ".join(c.alternatives[0].transcript for c in channels if c.alternatives).strip()
