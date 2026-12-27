import time
from typing import Any

import httpx
import jwt

from persuadle.domain.errors import NotSignedInError, ProviderUnavailableError

ALGORITHM = "ES256"
AUDIENCE = "authenticated"
KEYS_FRESH_SECONDS = 600
KEYS_RETRY_SECONDS = 15
TIMEOUT_SECONDS = 5.0


class SupabaseIdentity:
    """Checks Supabase logins with the project's public keys, so no secret is needed."""

    def __init__(self, client: httpx.AsyncClient, project_url: str) -> None:
        self._client = client
        self._issuer = f"{project_url.rstrip('/')}/auth/v1"
        self._keys: dict[str, jwt.PyJWK] = {}
        self._fetched_at = float("-inf")

    async def player_id(self, token: str) -> str:
        try:
            header = jwt.get_unverified_header(token)
            if header.get("alg") != ALGORITHM:
                raise NotSignedInError("Unexpected signing method")
            key = await self._key(str(header.get("kid", "")))
            claims: dict[str, Any] = jwt.decode(
                token,
                key,
                algorithms=[ALGORITHM],
                audience=AUDIENCE,
                issuer=self._issuer,
                options={"require": ["exp", "sub", "aud", "iss"]},
            )
        except jwt.PyJWTError as error:
            raise NotSignedInError(type(error).__name__) from error
        if claims.get("is_anonymous"):
            raise NotSignedInError("Anonymous login")
        return str(claims["sub"])

    async def _key(self, key_id: str) -> jwt.PyJWK:
        age = time.monotonic() - self._fetched_at
        is_unknown = key_id not in self._keys and age > KEYS_RETRY_SECONDS
        if age > KEYS_FRESH_SECONDS or is_unknown:
            await self._fetch_keys()
        try:
            return self._keys[key_id]
        except KeyError as error:
            raise NotSignedInError("Unknown signing key") from error

    async def _fetch_keys(self) -> None:
        try:
            response = await self._client.get(
                f"{self._issuer}/.well-known/jwks.json", timeout=TIMEOUT_SECONDS
            )
            response.raise_for_status()
            keys = jwt.PyJWKSet.from_dict(response.json()).keys
        except (httpx.HTTPError, jwt.PyJWTError, ValueError) as error:
            raise ProviderUnavailableError(f"sign-in keys: {type(error).__name__}") from error
        self._keys = {key.key_id: key for key in keys if key.key_id}
        self._fetched_at = time.monotonic()
