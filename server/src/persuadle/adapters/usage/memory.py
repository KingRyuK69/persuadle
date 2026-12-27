from collections import Counter
from datetime import date


class MemoryUsageLedger:
    """Counts in this process only, so it suits one local server and tests."""

    def __init__(self) -> None:
        self._used: Counter[tuple[str, date]] = Counter()

    async def take(self, bucket: str, day: date, amount: int, limit: int) -> bool:
        if self._used[bucket, day] + amount > limit:
            return False
        self._used[bucket, day] += amount
        return True
