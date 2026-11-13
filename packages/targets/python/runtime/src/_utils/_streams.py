from typing import Any
from typing_extensions import Iterator, AsyncIterator


def consume_sync_iterator(iterator: Iterator[Any]) -> None:
    """Exhaust the iterator, discarding what it yields."""
    for _ in iterator:
        pass


async def consume_async_iterator(iterator: AsyncIterator[Any]) -> None:
    """Exhaust the async iterator, discarding what it yields."""
    async for _ in iterator:
        pass
