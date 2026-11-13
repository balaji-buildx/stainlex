from __future__ import annotations

import json
import inspect
from types import TracebackType
from typing import TYPE_CHECKING, Any, Generic, TypeVar, Iterator, Optional, AsyncIterator, cast
from typing_extensions import Self, Protocol, TypeGuard, override, get_origin, runtime_checkable

import httpx

from ._utils import is_mapping, extract_type_var_from_base
from ._exceptions import APIError

if TYPE_CHECKING:
    from ._client import __CLIENT__, Async__CLIENT__
    from ._models import FinalRequestOptions


_T = TypeVar("_T")


class Stream(Generic[_T]):
    """The events of a server-sent event response, read one at a time as the caller iterates.

    Each event is built as `cast_to`. The connection is released when the events run out, when the
    caller stops early (leaving a `with` block or calling `close()`), or when reading fails.
    """

    response: httpx.Response
    _options: Optional[FinalRequestOptions] = None
    _decoder: SSEBytesDecoder

    def __init__(
        self,
        *,
        cast_to: type[_T],
        response: httpx.Response,
        client: __CLIENT__,
        options: Optional[FinalRequestOptions] = None,
    ) -> None:
        self.response = response
        self._cast_to = cast_to
        self._client = client
        self._options = options
        self._decoder = client._make_sse_decoder()
        self._iterator = self.__stream__()

    def __next__(self) -> _T:
        return self._iterator.__next__()

    def __iter__(self) -> Iterator[_T]:
        yield from self._iterator

    def _iter_events(self) -> Iterator[ServerSentEvent]:
        yield from self._decoder.iter_bytes(self.response.iter_bytes())

    def __stream__(self) -> Iterator[_T]:
        cast_to = cast(Any, self._cast_to)
        response = self.response
        process_data = self._client._process_response_data
        iterator = self._iter_events()

        try:
            for sse in iterator:
                # @stainlex-slot sseEventHandlers
                yield process_data(data=sse.json(), cast_to=cast_to, response=response)
                # @stainlex-slot-end
        finally:
            # However the loop ends, the connection is given back.
            response.close()

    def __enter__(self) -> Self:
        return self

    def __exit__(
        self,
        exc_type: type[BaseException] | None,
        exc: BaseException | None,
        exc_tb: TracebackType | None,
    ) -> None:
        self.close()

    def close(self) -> None:
        """Closes the response, releasing its connection. Reading every event closes it too."""
        self.response.close()


class AsyncStream(Generic[_T]):
    """`Stream` for the async client: the events of a server-sent event response, read with `async for`."""

    response: httpx.Response
    _options: Optional[FinalRequestOptions] = None
    _decoder: SSEDecoder | SSEBytesDecoder

    def __init__(
        self,
        *,
        cast_to: type[_T],
        response: httpx.Response,
        client: Async__CLIENT__,
        options: Optional[FinalRequestOptions] = None,
    ) -> None:
        self.response = response
        self._cast_to = cast_to
        self._client = client
        self._options = options
        self._decoder = client._make_sse_decoder()
        self._iterator = self.__stream__()

    async def __anext__(self) -> _T:
        return await self._iterator.__anext__()

    async def __aiter__(self) -> AsyncIterator[_T]:
        async for item in self._iterator:
            yield item

    async def _iter_events(self) -> AsyncIterator[ServerSentEvent]:
        async for sse in self._decoder.aiter_bytes(self.response.aiter_bytes()):
            yield sse

    async def __stream__(self) -> AsyncIterator[_T]:
        cast_to = cast(Any, self._cast_to)
        response = self.response
        process_data = self._client._process_response_data
        iterator = self._iter_events()

        try:
            async for sse in iterator:
                # @stainlex-slot asyncSseEventHandlers
                yield process_data(data=sse.json(), cast_to=cast_to, response=response)
                # @stainlex-slot-end
        finally:
            # However the loop ends, the connection is given back.
            await response.aclose()

    async def __aenter__(self) -> Self:
        return self

    async def __aexit__(
        self,
        exc_type: type[BaseException] | None,
        exc: BaseException | None,
        exc_tb: TracebackType | None,
    ) -> None:
        await self.close()

    async def close(self) -> None:
        """Closes the response, releasing its connection. Reading every event closes it too."""
        await self.response.aclose()


def _error_message(error: object) -> str:
    """The text of a stream's error: its `message` when it carries one as a string."""
    message = error.get("message") if is_mapping(error) else None
    if isinstance(message, str) and message:
        return message
    return "An error occurred during streaming"


def _raise_on_error_property(data: object, error_property: str, response: httpx.Response) -> object:
    """The event's parsed data, unless its `error_property` is present and truthy: then that error is raised."""
    error = data.get(error_property) if is_mapping(data) else None
    if error:
        raise APIError(_error_message(error), response.request, body=error)
    return data


def _event_error(sse: ServerSentEvent, error_property: Optional[str], response: httpx.Response) -> APIError:
    """The error an error event stands for. Its body is the event's JSON data, or its text when the
    data is not JSON; with `error_property`, it is that property instead when the data has it."""
    try:
        body: object = sse.json()
    except ValueError:
        body = sse.data
    if error_property is not None and is_mapping(body) and error_property in body:
        body = body[error_property]
    return APIError(_error_message(body), response.request, body=body)


class ServerSentEvent:
    """One event of an event stream: its type, data, id and reconnection time, each as the server sent it."""

    def __init__(
        self,
        *,
        event: str | None = None,
        data: str | None = None,
        id: str | None = None,
        retry: int | None = None,
    ) -> None:
        self._id = id
        self._data = data or ""
        self._event = event or None
        self._retry = retry

    @property
    def event(self) -> str | None:
        return self._event

    @property
    def id(self) -> str | None:
        return self._id

    @property
    def retry(self) -> int | None:
        return self._retry

    @property
    def data(self) -> str:
        return self._data

    def json(self) -> Any:
        return json.loads(self.data)

    @override
    def __repr__(self) -> str:
        return f"ServerSentEvent(event={self.event}, data={self.data}, id={self.id}, retry={self.retry})"


_EVENT_ENDINGS = (b"\r\r", b"\n\n", b"\r\n\r\n")


class SSEDecoder:
    """Reads an event stream's bytes into `ServerSentEvent`s, following the WHATWG event-stream rules.

    The body is first cut where a blank line ends an event, then each event's lines are read one by
    one. The last event id is remembered across events, as the standard asks.
    """

    _data: list[str]
    _event: str | None
    _retry: int | None
    _last_event_id: str | None

    def __init__(self) -> None:
        self._event = None
        self._data = []
        self._last_event_id = None
        self._retry = None

    def iter_bytes(self, iterator: Iterator[bytes]) -> Iterator[ServerSentEvent]:
        """The events in a stream of raw bytes, in order."""
        for chunk in self._iter_chunks(iterator):
            yield from self._decode_chunk(chunk)

    def _iter_chunks(self, iterator: Iterator[bytes]) -> Iterator[bytes]:
        """The raw bytes regrouped so each piece ends where an event ends, the remainder last."""
        pending = b""
        for piece in iterator:
            for line in piece.splitlines(keepends=True):
                pending += line
                if pending.endswith(_EVENT_ENDINGS):
                    yield pending
                    pending = b""
        if pending:
            yield pending

    async def aiter_bytes(self, iterator: AsyncIterator[bytes]) -> AsyncIterator[ServerSentEvent]:
        """The events in an async stream of raw bytes, in order."""
        async for chunk in self._aiter_chunks(iterator):
            for sse in self._decode_chunk(chunk):
                yield sse

    async def _aiter_chunks(self, iterator: AsyncIterator[bytes]) -> AsyncIterator[bytes]:
        """`_iter_chunks` over an async stream."""
        pending = b""
        async for piece in iterator:
            for line in piece.splitlines(keepends=True):
                pending += line
                if pending.endswith(_EVENT_ENDINGS):
                    yield pending
                    pending = b""
        if pending:
            yield pending

    def _decode_chunk(self, chunk: bytes) -> Iterator[ServerSentEvent]:
        # The bytes are split before decoding, so only `\r` and `\n` end a line.
        for raw_line in chunk.splitlines():
            sse = self.decode(raw_line.decode("utf-8"))
            if sse:
                yield sse

    def decode(self, line: str) -> ServerSentEvent | None:
        """Reads one line. A blank line ends the event and returns it; any other line returns `None`.

        See https://html.spec.whatwg.org/multipage/server-sent-events.html#event-stream-interpretation
        """
        if not line:
            return self._dispatch()
        if line.startswith(":"):
            return None

        name, _, value = line.partition(":")
        value = value[1:] if value.startswith(" ") else value
        if name == "event":
            self._event = value
        elif name == "data":
            self._data.append(value)
        elif name == "id" and "\0" not in value:
            self._last_event_id = value
        elif name == "retry":
            self._retry = _to_int(value, self._retry)
        return None

    def _dispatch(self) -> ServerSentEvent | None:
        """The event the fields read so far make, or `None` when no field was read; the fields are
        then reset, all but the last event id."""
        if not self._event and not self._data and not self._last_event_id and self._retry is None:
            return None
        sse = ServerSentEvent(
            event=self._event,
            data="\n".join(self._data),
            id=self._last_event_id,
            retry=self._retry,
        )
        self._event = None
        self._data = []
        self._retry = None
        return sse


def _to_int(value: str, fallback: int | None) -> int | None:
    """The value as an int, or the fallback when it is not one."""
    try:
        return int(value)
    except (TypeError, ValueError):
        return fallback


@runtime_checkable
class SSEBytesDecoder(Protocol):
    def iter_bytes(self, iterator: Iterator[bytes]) -> Iterator[ServerSentEvent]:
        """The events in a stream of raw bytes, in order."""
        ...

    def aiter_bytes(self, iterator: AsyncIterator[bytes]) -> AsyncIterator[ServerSentEvent]:
        """The events in an async stream of raw bytes, in order."""
        ...


def is_stream_class_type(typ: type) -> TypeGuard[type[Stream[object]] | type[AsyncStream[object]]]:
    """Whether the type, or the generic it parameterises, is `Stream` or `AsyncStream` or a subclass."""
    origin = get_origin(typ) or typ
    return inspect.isclass(origin) and issubclass(origin, (Stream, AsyncStream))


def extract_stream_chunk_type(
    stream_cls: type,
    *,
    failure_message: str | None = None,
) -> type:
    """The event type a stream class yields: `T` of `Stream[T]`, or of the `Stream[T]` a subclass
    such as `class Events(Stream[Event])` derives from."""
    from ._base_client import Stream, AsyncStream

    return extract_type_var_from_base(
        stream_cls,
        index=0,
        generic_bases=cast("tuple[type, ...]", (Stream, AsyncStream)),
        failure_message=failure_message,
    )
