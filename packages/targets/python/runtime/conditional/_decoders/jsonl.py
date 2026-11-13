from __future__ import annotations

from typing_extensions import Generic, TypeVar, Iterator, AsyncIterator

import httpx

from .. import _streaming
from .._models import construct_type_unchecked

_T = TypeVar("_T")

_LINE_ENDINGS = (b"\r", b"\n", b"\r\n")


def _complete_lines(pending: bytes, chunk: bytes) -> tuple[list[bytes], bytes]:
    """Adds a chunk to the bytes held over from the last one; returns the lines it completes and
    what is left over for the next."""
    lines: list[bytes] = []
    for piece in chunk.splitlines(keepends=True):
        pending += piece
        if pending.endswith(_LINE_ENDINGS):
            # A blank line carries no value, so it is skipped.
            if pending.strip():
                lines.append(pending)
            pending = b""
    return lines, pending


class JSONLDecoder(Generic[_T]):
    """Reads a [JSON Lines](https://jsonlines.org) body one line at a time, building each line as
    `line_type` as the caller iterates. The `streaming.on_event` handlers a line can match are applied
    to it, as a server-sent event's are."""

    http_response: httpx.Response
    """The response whose body is read."""

    def __init__(
        self,
        *,
        raw_iterator: Iterator[bytes],
        line_type: type[_T],
        http_response: httpx.Response,
    ) -> None:
        super().__init__()
        self.http_response = http_response
        self._raw_iterator = raw_iterator
        self._line_type = line_type
        self._iterator = self.__decode__()

    def close(self) -> None:
        """Closes the response, releasing its connection. Reading every line closes it too."""
        self.http_response.close()

    def _iter_events(self) -> Iterator[_streaming.ServerSentEvent]:
        pending = b""
        for chunk in self._raw_iterator:
            lines, pending = _complete_lines(pending, chunk)
            for line in lines:
                yield _streaming.ServerSentEvent(data=line.decode("utf-8"))
        # A last line need not end in a line break.
        if pending.strip():
            yield _streaming.ServerSentEvent(data=pending.decode("utf-8"))

    def __decode__(self) -> Iterator[_T]:
        iterator = self._iter_events()

        try:
            for sse in iterator:
                # @stainlex-slot jsonlLineHandlers
                yield construct_type_unchecked(value=sse.json(), type_=self._line_type)
                # @stainlex-slot-end
        finally:
            # However the loop ends, the connection is given back.
            self.http_response.close()

    def __next__(self) -> _T:
        return self._iterator.__next__()

    def __iter__(self) -> Iterator[_T]:
        yield from self._iterator


class AsyncJSONLDecoder(Generic[_T]):
    """`JSONLDecoder` for the async client, read with `async for`."""

    http_response: httpx.Response

    def __init__(
        self,
        *,
        raw_iterator: AsyncIterator[bytes],
        line_type: type[_T],
        http_response: httpx.Response,
    ) -> None:
        super().__init__()
        self.http_response = http_response
        self._raw_iterator = raw_iterator
        self._line_type = line_type
        self._iterator = self.__decode__()

    async def close(self) -> None:
        """Closes the response, releasing its connection. Reading every line closes it too."""
        await self.http_response.aclose()

    async def _iter_events(self) -> AsyncIterator[_streaming.ServerSentEvent]:
        pending = b""
        async for chunk in self._raw_iterator:
            lines, pending = _complete_lines(pending, chunk)
            for line in lines:
                yield _streaming.ServerSentEvent(data=line.decode("utf-8"))
        if pending.strip():
            yield _streaming.ServerSentEvent(data=pending.decode("utf-8"))

    async def __decode__(self) -> AsyncIterator[_T]:
        iterator = self._iter_events()

        try:
            async for sse in iterator:
                # @stainlex-slot asyncJsonlLineHandlers
                yield construct_type_unchecked(value=sse.json(), type_=self._line_type)
                # @stainlex-slot-end
        finally:
            await self.http_response.aclose()

    async def __anext__(self) -> _T:
        return await self._iterator.__anext__()

    async def __aiter__(self) -> AsyncIterator[_T]:
        async for item in self._iterator:
            yield item
