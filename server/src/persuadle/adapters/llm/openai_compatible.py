import json
from collections.abc import AsyncGenerator, Sequence
from typing import Any

import httpx

from persuadle.config import LLMSettings
from persuadle.domain.errors import ProviderRejectedError, ProviderUnavailableError
from persuadle.domain.models import Message

RETRYABLE_STATUSES = frozenset({408, 429, 500, 502, 503, 504})
MAX_REPLY_TOKENS = 160
DATA_PREFIX = "data:"
END_OF_STREAM = "[DONE]"


class OpenAICompatibleLLM:
    """Any endpoint that streams /chat/completions: OpenRouter, Groq, Ollama."""

    def __init__(self, client: httpx.AsyncClient, settings: LLMSettings) -> None:
        self._client = client
        self._settings = settings

    @property
    def name(self) -> str:
        return self._settings.name

    async def stream(self, messages: Sequence[Message]) -> AsyncGenerator[str]:
        headers = {
            "Authorization": f"Bearer {self._settings.api_key.get_secret_value()}",
            **{k: v.get_secret_value() for k, v in self._settings.extra_headers.items()},
        }
        body = {
            "model": self._settings.model,
            "messages": [{"role": m.role, "content": m.content} for m in messages],
            "max_tokens": MAX_REPLY_TOKENS,
            "stream": True,
            **self._settings.extra_body,
        }
        url = f"{str(self._settings.base_url).rstrip('/')}/chat/completions"
        try:
            async with self._client.stream(
                "POST", url, json=body, headers=headers, timeout=self._settings.timeout_seconds
            ) as response:
                self._raise_for_status(response.status_code)
                async for line in response.aiter_lines():
                    if not line.startswith(DATA_PREFIX):
                        continue
                    data = line.removeprefix(DATA_PREFIX).strip()
                    if data == END_OF_STREAM:
                        return
                    if text := _delta(data):
                        yield text
        except httpx.TransportError as error:
            raise ProviderUnavailableError(f"{self.name}: {type(error).__name__}") from error

    def _raise_for_status(self, status: int) -> None:
        if status in RETRYABLE_STATUSES:
            raise ProviderUnavailableError(f"{self.name}: HTTP {status}")
        if status >= httpx.codes.BAD_REQUEST:
            raise ProviderRejectedError(f"{self.name}: HTTP {status}")


def _delta(data: str) -> str:
    try:
        event: Any = json.loads(data)
        if "error" in event:
            raise ProviderUnavailableError("The provider reported an error mid-stream")
        choices = event["choices"]
        return (choices[0]["delta"].get("content") or "") if choices else ""
    except (ValueError, KeyError, IndexError, TypeError, AttributeError) as error:
        raise ProviderRejectedError("The provider sent an unreadable stream event") from error
