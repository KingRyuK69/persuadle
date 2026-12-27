import logging
from collections.abc import Sequence

from persuadle.domain.errors import ProviderRejectedError, ProviderUnavailableError
from persuadle.ports.voice import Voice

logger = logging.getLogger(__name__)


class VoiceChain:
    """Tries each voice service in order until one speaks the line."""

    def __init__(self, voices: Sequence[Voice]) -> None:
        self._voices = voices

    @property
    def available(self) -> bool:
        return bool(self._voices)

    async def speak(self, text: str) -> bytes:
        """Return the line as MP3. Raises ProviderUnavailableError when no service can."""
        for voice in self._voices:
            try:
                return await voice.speak(text)
            except (ProviderUnavailableError, ProviderRejectedError) as error:
                logger.warning("voice_failed name=%s error=%s", voice.name, error)
        raise ProviderUnavailableError("No voice service answered")
