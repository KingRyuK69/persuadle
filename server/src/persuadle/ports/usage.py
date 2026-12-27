from datetime import date
from typing import Protocol


class UsageLedger(Protocol):
    async def take(self, bucket: str, day: date, amount: int, limit: int) -> bool:
        """Record the amount and return True, or change nothing and return False if over limit."""
        ...
