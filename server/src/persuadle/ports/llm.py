from collections.abc import AsyncGenerator, Sequence
from typing import Protocol

from persuadle.domain.models import Message


class LLM(Protocol):
    @property
    def name(self) -> str:
        """Return the configured name, used in logs and test reports."""
        ...

    def stream(self, messages: Sequence[Message]) -> AsyncGenerator[str]:
        """Yield the reply as it is written. Raises ProviderUnavailableError or Rejected."""
        ...
