from pathlib import Path
from typing import Any, Literal

from pydantic import AliasChoices, BaseModel, Field, HttpUrl, SecretStr, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

PACKAGE_ROOT = Path(__file__).parent
# The game's own story is not in the public repository, which carries a short sample instead.
STORY = PACKAGE_ROOT / "story"


class LLMSettings(BaseModel):
    name: str
    base_url: HttpUrl
    model: str
    api_key: SecretStr = SecretStr("")
    extra_headers: dict[str, SecretStr] = Field(default_factory=dict[str, SecretStr])
    extra_body: dict[str, Any] = Field(default_factory=dict[str, Any])
    timeout_seconds: float = 20.0


class VoiceSettings(BaseModel):
    provider: Literal["elevenlabs", "deepgram", "cartesia"]
    api_key: SecretStr
    voice: str
    model: str = ""
    timeout_seconds: float = 10.0


class HearingSettings(BaseModel):
    api_key: SecretStr
    model: str = "nova-3"
    timeout_seconds: float = 10.0


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="PERSUADLE_", env_file=".env", extra="ignore")

    llms: list[LLMSettings] = Field(default_factory=list[LLMSettings])
    voices: list[VoiceSettings] = Field(default_factory=list[VoiceSettings])
    hearing: HearingSettings | None = None
    database_url: SecretStr | None = None
    supabase_url: HttpUrl | None = None
    signing_key: SecretStr = SecretStr("")
    hosted: bool = Field(default=False, validation_alias=AliasChoices("PERSUADLE_HOSTED", "VERCEL"))
    turns_per_player: int = 60
    turns_per_day: int = 1500
    voice_characters_per_player: int = 6000
    voice_characters_per_day: int = 60000
    recordings_per_player: int = 60
    recordings_per_day: int = 800
    first_words_timeout_seconds: float = 4.0
    allowed_origins: list[str] = Field(default_factory=lambda: ["http://localhost:5173"])
    story_dir: Path = STORY if STORY.is_dir() else PACKAGE_ROOT / "story_sample"

    @field_validator("database_url")
    @classmethod
    def _use_psycopg(cls, url: SecretStr | None) -> SecretStr | None:
        if url is None or not url.get_secret_value():
            return None
        _, separator, rest = url.get_secret_value().partition("://")
        if not separator:
            raise ValueError("PERSUADLE_DATABASE_URL must start with postgresql://")
        return SecretStr(f"postgresql+psycopg://{rest}")
