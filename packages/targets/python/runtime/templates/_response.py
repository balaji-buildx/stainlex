from __future__ import annotations

import os
import inspect
import logging
import datetime
import functools
from types import TracebackType
from typing import (
    TYPE_CHECKING,
    Any,
    Dict,
    Union,
    Generic,
    TypeVar,
    Callable,
    Iterator,
    Optional,
    AsyncIterator,
    cast,
    overload,
)
from typing_extensions import Awaitable, ParamSpec, override, get_origin

import anyio
import httpx
import pydantic

from ._types import NoneType
from ._utils import is_given, extract_type_arg, is_annotated_type, is_type_alias_type, extract_type_var_from_base
from ._models import BaseModel, is_basemodel
from ._constants import RAW_RESPONSE_HEADER, OVERRIDE_CAST_TO_HEADER
from ._streaming import Stream, AsyncStream, is_stream_class_type, extract_stream_chunk_type
from ._exceptions import __CLIENT__Error, APIResponseValidationError
# @stainlex-slot jsonlDecoderImport
from ._decoders.jsonl import JSONLDecoder, AsyncJSONLDecoder
# @stainlex-slot-end

if TYPE_CHECKING:
    from ._models import FinalRequestOptions
    from ._base_client import BaseClient


P = ParamSpec("P")
R = TypeVar("R")
_T = TypeVar("_T")
_APIResponseT = TypeVar("_APIResponseT", bound="APIResponse[Any]")
_AsyncAPIResponseT = TypeVar("_AsyncAPIResponseT", bound="AsyncAPIResponse[Any]")

log: logging.Logger = logging.getLogger(__name__)

# What a response body is read as for each plain type a call may ask for.
_SCALAR_READERS: tuple[tuple[type, Callable[[httpx.Response], object]], ...] = (
    (str, lambda response: response.text),
    (bytes, lambda response: response.content),
    (int, lambda response: int(response.text)),
    (float, lambda response: float(response.text)),
    (bool, lambda response: response.text.lower() == "true"),
)


class BaseAPIResponse(Generic[R]):
    """What the sync and async responses share: the raw httpx response and how its body is parsed."""

    _cast_to: type[R]
    _client: BaseClient[Any, Any]
    _parsed_by_type: dict[type[Any], Any]
    _is_sse_stream: bool
    _stream_cls: type[Stream[Any]] | type[AsyncStream[Any]] | None
    _options: FinalRequestOptions

    http_response: httpx.Response

    retries_taken: int
    """How many times the request was retried before this response; `0` when the first try answered."""

    def __init__(
        self,
        *,
        raw: httpx.Response,
        cast_to: type[R],
        client: BaseClient[Any, Any],
        stream: bool,
        stream_cls: type[Stream[Any]] | type[AsyncStream[Any]] | None,
        options: FinalRequestOptions,
        retries_taken: int = 0,
    ) -> None:
        self._cast_to = cast_to
        self._client = client
        self._parsed_by_type = {}
        self._is_sse_stream = stream
        self._stream_cls = stream_cls
        self._options = options
        self.http_response = raw
        self.retries_taken = retries_taken

    @property
    def headers(self) -> httpx.Headers:
        return self.http_response.headers

    @property
    def http_request(self) -> httpx.Request:
        """The request this response answers."""
        return self.http_response.request

    @property
    def status_code(self) -> int:
        return self.http_response.status_code

    @property
    def url(self) -> httpx.URL:
        """The URL the request went to."""
        return self.http_response.url

    @property
    def method(self) -> str:
        return self.http_request.method

    @property
    def http_version(self) -> str:
        return self.http_response.http_version

    @property
    def elapsed(self) -> datetime.timedelta:
        """How long the request took, from sending it to the end of the response."""
        return self.http_response.elapsed

    @property
    def is_closed(self) -> bool:
        """Whether the body has been read to its end or closed.

        While it is `False` the connection is still held: read the body or call `close()` before
        dropping the response.
        """
        return self.http_response.is_closed

    @override
    def __repr__(self) -> str:
        return (
            f"<{self.__class__.__name__} [{self.status_code} {self.http_response.reason_phrase}] type={self._cast_to}>"
        )

    def _remember(self, cache_key: type[Any], parsed: Any) -> Any:
        """Applies the call's `post_parser`, if it set one, and keeps the result for the next `parse()`."""
        if is_given(self._options.post_parser):
            parsed = self._options.post_parser(parsed)
        self._parsed_by_type[cache_key] = parsed
        return parsed

    def _parse(self, *, to: type[_T] | None = None) -> R | _T:
        cast_to = to if to is not None else self._cast_to
        if is_type_alias_type(cast_to):
            cast_to = cast_to.__value__  # type: ignore[unreachable]
        if cast_to and is_annotated_type(cast_to):
            cast_to = extract_type_arg(cast_to, 0)
        origin = get_origin(cast_to) or cast_to

        # @stainlex-slot jsonlDecoderParse
        if inspect.isclass(origin) and issubclass(cast(Any, origin), (JSONLDecoder, AsyncJSONLDecoder)):
            # A JSON Lines body is read lazily, a line at a time, as the caller iterates.
            is_async = issubclass(cast(Any, origin), AsyncJSONLDecoder)
            response = self.http_response
            lines = response.aiter_bytes(chunk_size=64) if is_async else response.iter_bytes(chunk_size=64)
            decoder = cast(Any, cast_to)(raw_iterator=lines, line_type=extract_type_arg(cast_to, 0), http_response=response)
            return cast(R, decoder)
        # @stainlex-slot-end

        if self._is_sse_stream:
            return self._parse_stream(cast_to, to)
        if cast_to is NoneType:
            return cast(R, None)
        for scalar_type, read in _SCALAR_READERS:
            if cast_to == scalar_type:
                return cast(R, read(self.http_response))
        if origin == APIResponse:
            raise RuntimeError("Unexpected state - cast_to is `APIResponse`")
        if inspect.isclass(origin) and issubclass(origin, httpx.Response):
            # Only httpx's own class can be handed back as is; building a subclass is left to httpx.
            if cast_to != httpx.Response:
                raise ValueError(f"Subclasses of httpx.Response cannot be passed to `cast_to`")
            return cast(R, self.http_response)
        self._check_cast_to(cast_to, origin)
        return self._parse_body(cast_to)

    def _parse_stream(self, cast_to: Any, to: type[_T] | None) -> R | _T:
        """The stream object an event-stream response is read through: the caller's `to`, else the
        call's `stream_cls`, else the client's default stream class."""
        if to:
            if not is_stream_class_type(to):
                raise TypeError(f"Expected custom parse type to be a subclass of {Stream} or {AsyncStream}")
            event_type = extract_stream_chunk_type(
                to,
                failure_message="Expected custom stream type to be passed with a type argument, e.g. Stream[ChunkType]",
            )
            return cast(_T, self._open_stream(to, event_type))
        if self._stream_cls:
            return cast(R, self._open_stream(self._stream_cls, extract_stream_chunk_type(self._stream_cls)))
        stream_cls = cast("type[Stream[Any]] | type[AsyncStream[Any]] | None", self._client._default_stream_cls)
        if stream_cls is None:
            raise MissingStreamClassError()
        return cast(R, self._open_stream(stream_cls, cast_to))

    def _open_stream(self, stream_cls: Any, event_type: Any) -> Any:
        return stream_cls(
            cast_to=event_type,
            response=self.http_response,
            client=cast(Any, self._client),
            options=self._options,
        )

    @staticmethod
    def _check_cast_to(cast_to: Any, origin: Any) -> None:
        """Refuses a `cast_to` a JSON body cannot be parsed into."""
        if (
            inspect.isclass(origin)
            and not issubclass(origin, BaseModel)
            and issubclass(origin, pydantic.BaseModel)
        ):
            raise TypeError(
                "Pydantic models must subclass our base model type, e.g. `from _stainlex_pkg import BaseModel`"
            )
        if (
            cast_to is not object
            and not origin is list
            and not origin is dict
            and not origin is Union
            and not issubclass(origin, BaseModel)
        ):
            raise RuntimeError(
                f"Unsupported type, expected {cast_to} to be a subclass of {BaseModel}, {dict}, {list}, {Union}, {NoneType}, {str} or {httpx.Response}."
            )

    def _parse_body(self, cast_to: Any) -> R:
        """The JSON body built as `cast_to`. A body sent as something other than JSON is returned as
        text, unless it still reads as JSON for a model, or strict validation refuses it."""
        response = self.http_response
        # The media type alone, without parameters such as `; charset=utf-8`.
        content_type = response.headers.get("content-type", "*").split(";")[0]
        if content_type.endswith("json"):
            return cast(R, self._client._process_response_data(data=response.json(), cast_to=cast_to, response=response))

        if is_basemodel(cast_to):
            try:
                data = response.json()
            except Exception as exc:
                log.debug("Could not read JSON from response data due to %s - %s", type(exc), exc)
            else:
                return cast(R, self._client._process_response_data(data=data, cast_to=cast_to, response=response))

        if self._client._strict_response_validation:
            raise APIResponseValidationError(
                response=response,
                message=f"Expected Content-Type response header to be `application/json` but received `{content_type}` instead.",
                body=response.text,
            )
        return cast(R, response.text)


class APIResponse(BaseAPIResponse[R]):
    """A response of the sync client, before its body is parsed."""

    @overload
    def parse(self, *, to: type[_T]) -> _T: ...

    @overload
    def parse(self) -> R: ...

    def parse(self, *, to: type[_T] | None = None) -> R | _T:
        """The body as the call's return type, or as `to` when given, read once and then kept.

        `to` can be one of the SDK's models, a `dict`, `list` or `Union` of them, `str`, `int`,
        `float`, `bool`, `bytes` or `httpx.Response`:

        ```py
        card = response.parse(to=Card)
        ```

        `read()`, `json()` and the `iter_*` methods give the body without parsing it.
        """
        cache_key = to if to is not None else self._cast_to
        cached = self._parsed_by_type.get(cache_key)
        if cached is not None:
            return cached  # type: ignore[no-any-return]
        if not self._is_sse_stream:
            self.read()
        return self._remember(cache_key, self._parse(to=to))  # type: ignore[no-any-return]

    def read(self) -> bytes:
        """The whole body, as bytes."""
        try:
            return self.http_response.read()
        except httpx.StreamConsumed as exc:
            raise StreamAlreadyConsumed() from exc

    def text(self) -> str:
        """The whole body, decoded to text."""
        self.read()
        return self.http_response.text

    def json(self) -> object:
        """The whole body, decoded from JSON."""
        self.read()
        return self.http_response.json()

    def close(self) -> None:
        """Closes the response, releasing its connection. Reading the whole body closes it too."""
        self.http_response.close()

    def iter_bytes(self, chunk_size: int | None = None) -> Iterator[bytes]:
        """The body as it arrives, in byte chunks, with gzip, deflate and brotli undone."""
        yield from self.http_response.iter_bytes(chunk_size)

    def iter_text(self, chunk_size: int | None = None) -> Iterator[str]:
        """The body as it arrives, in text chunks, decoded with the response's detected encoding."""
        yield from self.http_response.iter_text(chunk_size)

    def iter_lines(self) -> Iterator[str]:
        """The body as it arrives, one line at a time."""
        yield from self.http_response.iter_lines()


class AsyncAPIResponse(BaseAPIResponse[R]):
    """A response of the async client, before its body is parsed."""

    @overload
    async def parse(self, *, to: type[_T]) -> _T: ...

    @overload
    async def parse(self) -> R: ...

    async def parse(self, *, to: type[_T] | None = None) -> R | _T:
        """The body as the call's return type, or as `to` when given, read once and then kept.

        `to` can be one of the SDK's models, a `dict`, `list` or `Union` of them, `str` or
        `httpx.Response`:

        ```py
        card = await response.parse(to=Card)
        ```

        `read()`, `json()` and the `iter_*` methods give the body without parsing it.
        """
        cache_key = to if to is not None else self._cast_to
        cached = self._parsed_by_type.get(cache_key)
        if cached is not None:
            return cached  # type: ignore[no-any-return]
        if not self._is_sse_stream:
            await self.read()
        return self._remember(cache_key, self._parse(to=to))  # type: ignore[no-any-return]

    async def read(self) -> bytes:
        """The whole body, as bytes."""
        try:
            return await self.http_response.aread()
        except httpx.StreamConsumed as exc:
            raise StreamAlreadyConsumed() from exc

    async def text(self) -> str:
        """The whole body, decoded to text."""
        await self.read()
        return self.http_response.text

    async def json(self) -> object:
        """The whole body, decoded from JSON."""
        await self.read()
        return self.http_response.json()

    async def close(self) -> None:
        """Closes the response, releasing its connection. Reading the whole body closes it too."""
        await self.http_response.aclose()

    async def iter_bytes(self, chunk_size: int | None = None) -> AsyncIterator[bytes]:
        """The body as it arrives, in byte chunks, with gzip, deflate and brotli undone."""
        async for chunk in self.http_response.aiter_bytes(chunk_size):
            yield chunk

    async def iter_text(self, chunk_size: int | None = None) -> AsyncIterator[str]:
        """The body as it arrives, in text chunks, decoded with the response's detected encoding."""
        async for chunk in self.http_response.aiter_text(chunk_size):
            yield chunk

    async def iter_lines(self) -> AsyncIterator[str]:
        """The body as it arrives, one line at a time."""
        async for chunk in self.http_response.aiter_lines():
            yield chunk


class BinaryAPIResponse(APIResponse[bytes]):
    """A response whose body is binary, read whole. To write a large body out as it arrives, call
    the method through `.with_streaming_response` instead."""

    def write_to_file(
        self,
        file: str | os.PathLike[str],
    ) -> None:
        """Writes the body to a file, given by name or as a path-like object such as `pathlib.Path`."""
        with open(file, mode="wb") as f:
            for data in self.iter_bytes():
                f.write(data)


class AsyncBinaryAPIResponse(AsyncAPIResponse[bytes]):
    """`BinaryAPIResponse` for the async client."""

    async def write_to_file(
        self,
        file: str | os.PathLike[str],
    ) -> None:
        """Writes the body to a file, given by name or as a path-like object such as `pathlib.Path`."""
        path = anyio.Path(file)
        async with await path.open(mode="wb") as f:
            async for data in self.iter_bytes():
                await f.write(data)


class StreamedBinaryAPIResponse(APIResponse[bytes]):
    def stream_to_file(
        self,
        file: str | os.PathLike[str],
        *,
        chunk_size: int | None = None,
    ) -> None:
        """Writes the body to a file as it arrives, chunk by chunk."""
        with open(file, mode="wb") as f:
            for data in self.iter_bytes(chunk_size):
                f.write(data)


class AsyncStreamedBinaryAPIResponse(AsyncAPIResponse[bytes]):
    async def stream_to_file(
        self,
        file: str | os.PathLike[str],
        *,
        chunk_size: int | None = None,
    ) -> None:
        """Writes the body to a file as it arrives, chunk by chunk."""
        path = anyio.Path(file)
        async with await path.open(mode="wb") as f:
            async for data in self.iter_bytes(chunk_size):
                await f.write(data)


class MissingStreamClassError(TypeError):
    def __init__(self) -> None:
        super().__init__(
            "The `stream` argument was set to `True` but the `stream_cls` argument was not given. See `_stainlex_pkg._streaming` for reference",
        )


class StreamAlreadyConsumed(__CLIENT__Error):
    """Raised when a body that was already streamed is read or streamed again, such as `read()`
    after `iter_lines()`. Read the body first, or keep what the stream gave, to use it twice."""

    def __init__(self) -> None:
        message = (
            "Attempted to read or stream some content, but the content has "
            "already been streamed. "
            "This could be due to attempting to stream the response "
            "content more than once."
            "\n\n"
            "You can fix this by manually accumulating the response content while streaming "
            "or by calling `.read()` before starting to stream."
        )
        super().__init__(message)


class ResponseContextManager(Generic[_APIResponseT]):
    """Sends the request only when the `with` block is entered, and closes the response when it is left."""

    def __init__(self, request_func: Callable[[], _APIResponseT]) -> None:
        self._request_func = request_func
        self.__response: _APIResponseT | None = None

    def __enter__(self) -> _APIResponseT:
        self.__response = self._request_func()
        return self.__response

    def __exit__(
        self,
        exc_type: type[BaseException] | None,
        exc: BaseException | None,
        exc_tb: TracebackType | None,
    ) -> None:
        if self.__response is not None:
            self.__response.close()


class AsyncResponseContextManager(Generic[_AsyncAPIResponseT]):
    """`ResponseContextManager` for the async client, entered with `async with`."""

    def __init__(self, api_request: Awaitable[_AsyncAPIResponseT]) -> None:
        self._api_request = api_request
        self.__response: _AsyncAPIResponseT | None = None

    async def __aenter__(self) -> _AsyncAPIResponseT:
        self.__response = await self._api_request
        return self.__response

    async def __aexit__(
        self,
        exc_type: type[BaseException] | None,
        exc: BaseException | None,
        exc_tb: TracebackType | None,
    ) -> None:
        if self.__response is not None:
            await self.__response.close()


def _mark_raw_response(kwargs: Dict[str, Any], mode: str, response_cls: Optional[type] = None) -> None:
    """Adds the internal headers that make the base client hand back the raw response (`raw`) or
    leave its body unread (`stream`), and parse it as `response_cls` when given. The caller's own
    `extra_headers` are copied, not changed."""
    extra_headers: Dict[str, Any] = {**(kwargs.get("extra_headers") or {})}
    extra_headers[RAW_RESPONSE_HEADER] = mode
    if response_cls is not None:
        extra_headers[OVERRIDE_CAST_TO_HEADER] = response_cls
    kwargs["extra_headers"] = extra_headers


def to_streamed_response_wrapper(func: Callable[P, R]) -> Callable[P, ResponseContextManager[APIResponse[R]]]:
    """Wraps a resource method so it returns a context manager over its unread `APIResponse`."""

    @functools.wraps(func)
    def wrapped(*args: P.args, **kwargs: P.kwargs) -> ResponseContextManager[APIResponse[R]]:
        _mark_raw_response(kwargs, "stream")
        make_request = functools.partial(func, *args, **kwargs)
        return ResponseContextManager(cast(Callable[[], APIResponse[R]], make_request))

    return wrapped


def async_to_streamed_response_wrapper(
    func: Callable[P, Awaitable[R]],
) -> Callable[P, AsyncResponseContextManager[AsyncAPIResponse[R]]]:
    """`to_streamed_response_wrapper` for an async resource method."""

    @functools.wraps(func)
    def wrapped(*args: P.args, **kwargs: P.kwargs) -> AsyncResponseContextManager[AsyncAPIResponse[R]]:
        _mark_raw_response(kwargs, "stream")
        make_request = func(*args, **kwargs)
        return AsyncResponseContextManager(cast(Awaitable[AsyncAPIResponse[R]], make_request))

    return wrapped


def to_custom_streamed_response_wrapper(
    func: Callable[P, object],
    response_cls: type[_APIResponseT],
) -> Callable[P, ResponseContextManager[_APIResponseT]]:
    """`to_streamed_response_wrapper` whose response is the given concrete class, such as
    `StreamedBinaryAPIResponse`."""

    @functools.wraps(func)
    def wrapped(*args: P.args, **kwargs: P.kwargs) -> ResponseContextManager[_APIResponseT]:
        _mark_raw_response(kwargs, "stream", response_cls)
        make_request = functools.partial(func, *args, **kwargs)
        return ResponseContextManager(cast(Callable[[], _APIResponseT], make_request))

    return wrapped


def async_to_custom_streamed_response_wrapper(
    func: Callable[P, Awaitable[object]],
    response_cls: type[_AsyncAPIResponseT],
) -> Callable[P, AsyncResponseContextManager[_AsyncAPIResponseT]]:
    """`to_custom_streamed_response_wrapper` for an async resource method."""

    @functools.wraps(func)
    def wrapped(*args: P.args, **kwargs: P.kwargs) -> AsyncResponseContextManager[_AsyncAPIResponseT]:
        _mark_raw_response(kwargs, "stream", response_cls)
        make_request = func(*args, **kwargs)
        return AsyncResponseContextManager(cast(Awaitable[_AsyncAPIResponseT], make_request))

    return wrapped


def to_raw_response_wrapper(func: Callable[P, R]) -> Callable[P, APIResponse[R]]:
    """Wraps a resource method so it returns its `APIResponse`, read but not parsed."""

    @functools.wraps(func)
    def wrapped(*args: P.args, **kwargs: P.kwargs) -> APIResponse[R]:
        _mark_raw_response(kwargs, "raw")
        return cast(APIResponse[R], func(*args, **kwargs))

    return wrapped


def async_to_raw_response_wrapper(func: Callable[P, Awaitable[R]]) -> Callable[P, Awaitable[AsyncAPIResponse[R]]]:
    """`to_raw_response_wrapper` for an async resource method."""

    @functools.wraps(func)
    async def wrapped(*args: P.args, **kwargs: P.kwargs) -> AsyncAPIResponse[R]:
        _mark_raw_response(kwargs, "raw")
        return cast(AsyncAPIResponse[R], await func(*args, **kwargs))

    return wrapped


def to_custom_raw_response_wrapper(
    func: Callable[P, object],
    response_cls: type[_APIResponseT],
) -> Callable[P, _APIResponseT]:
    """`to_raw_response_wrapper` whose response is the given concrete class, such as `BinaryAPIResponse`."""

    @functools.wraps(func)
    def wrapped(*args: P.args, **kwargs: P.kwargs) -> _APIResponseT:
        _mark_raw_response(kwargs, "raw", response_cls)
        return cast(_APIResponseT, func(*args, **kwargs))

    return wrapped


def async_to_custom_raw_response_wrapper(
    func: Callable[P, Awaitable[object]],
    response_cls: type[_AsyncAPIResponseT],
) -> Callable[P, Awaitable[_AsyncAPIResponseT]]:
    """`to_custom_raw_response_wrapper` for an async resource method."""

    @functools.wraps(func)
    def wrapped(*args: P.args, **kwargs: P.kwargs) -> Awaitable[_AsyncAPIResponseT]:
        _mark_raw_response(kwargs, "raw", response_cls)
        return cast(Awaitable[_AsyncAPIResponseT], func(*args, **kwargs))

    return wrapped


def extract_response_type(typ: type[BaseAPIResponse[Any]]) -> type:
    """The body type a response class parses into: `T` of `APIResponse[T]`, or of the response
    class a subclass such as `class Raw(APIResponse[bytes])` derives from."""
    return extract_type_var_from_base(
        typ,
        generic_bases=cast("tuple[type, ...]", (BaseAPIResponse, APIResponse, AsyncAPIResponse)),
        index=0,
    )
