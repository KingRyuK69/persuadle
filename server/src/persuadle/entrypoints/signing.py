import hashlib
import hmac
import secrets

SIGNATURE_LENGTH = 32


class Signer:
    """Marks text and player ids as ours, so nobody can use the server as a free voice service."""

    def __init__(self, key: str) -> None:
        self._key = (key or secrets.token_hex(32)).encode()

    def sign(self, purpose: str, value: str) -> str:
        message = f"{purpose}\n{value}".encode()
        return hmac.new(self._key, message, hashlib.sha256).hexdigest()[:SIGNATURE_LENGTH]

    def matches(self, purpose: str, value: str, signature: str) -> bool:
        return hmac.compare_digest(self.sign(purpose, value), signature)
