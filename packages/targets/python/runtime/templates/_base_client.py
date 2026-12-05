from __future__ import annotations

import sys
import json
import time
import uuid
import asyncio
import inspect
import logging
import platform
import warnings
import email.utils
from types import TracebackType
from random import random
from typing import (
    TYPE_CHECKING,
    Any,
    Dict,
    # @stainlex-slot requestSecurityOption
    List,
    # @stainlex-slot-end
    Type,
    Tuple,
    Union,
    Generic,
    Mapping,
    TypeVar,
    Callable,
    Iterable,
    Iterator,
    Optional,
    Generator,
    AsyncIterator,
    cast,
    overload,
)
from typing_extensions import Literal, override, get_origin

import anyio
import httpx
import distro
import pydantic
from httpx import URL
from pydantic import PrivateAttr

from . import _exceptions
from ._qs import Querystring
from ._files import to_httpx_files, async_to_httpx_files
from ._types import (
    Body,
    Omit,
    Query,
    Headers,
    Timeout,
    NotGiven,
    ResponseT,
    AnyMapping,
    PostParser,
    BinaryTypes,
    RequestFiles,
    HttpxSendArgs,
    RequestOptions,
    AsyncBinaryTypes,
    HttpxRequestFiles,
    ModelBuilderProtocol,
    not_given,
)
from ._utils import is_dict, is_list, asyncify, is_given, lru_cache, is_mapping
from ._compat import PYDANTIC_V1, model_copy, model_dump
from ._models import GenericModel, FinalRequestOptions, validate_type, construct_type
from ._response import (
    APIResponse,
    BaseAPIResponse,
    AsyncAPIResponse,
    extract_response_type,
)
from ._constants import (
    DEFAULT_TIMEOUT,
    MAX_RETRY_DELAY,
    DEFAULT_MAX_RETRIES,
    INITIAL_RETRY_DELAY,
    RAW_RESPONSE_HEADER,
    OVERRIDE_CAST_TO_HEADER,
    DEFAULT_CONNECTION_LIMITS,
)
from ._streaming import Stream, SSEDecoder, AsyncStream, SSEBytesDecoder
from ._exceptions import (
    APIStatusError,
    APITimeoutError,
    APIConnectionError,
    APIResponseValidationError,
)
from ._utils._json import openapi_dumps
from ._utils._logs import redaction_filter

log: logging.Logger = logging.getLogger(__name__)
log.addFilter(redaction_filter)

SyncPageT = TypeVar("SyncPageT", bound="BaseSyncPage[Any]")
AsyncPageT = TypeVar("AsyncPageT", bound="BaseAsyncPage[Any]")

_T = TypeVar("_T")
_T_co = TypeVar("_T_co", covariant=True)

_StreamT = TypeVar("_StreamT", bound=Stream[Any])
_AsyncStreamT = TypeVar("_AsyncStreamT", bound=AsyncStream[Any])

# httpx's own default timeout. A caller's client still on it has not chosen a timeout, so ours applies.
if TYPE_CHECKING:
    from httpx._config import DEFAULT_TIMEOUT_CONFIG  # pyright: ignore[reportPrivateImportUsage]

    HTTPX_DEFAULT_TIMEOUT = DEFAULT_TIMEOUT_CONFIG
else:
    try:
        from httpx._config import DEFAULT_TIMEOUT_CONFIG as HTTPX_DEFAULT_TIMEOUT
    except ImportError:
        HTTPX_DEFAULT_TIMEOUT = Timeout(5.0)

# A server-requested wait longer than this is ignored in favour of the client's own backoff.
_MAX_RETRY_AFTER_SECONDS = 60

# Statuses retried when the server sends no `x-should-retry`; every 5xx is retried as well.
_RETRYABLE_STATUS_CODES = frozenset({408, 409, 429})

# `platform.machine()` values with a fixed architecture name; others are reported as `other:<machine>`.
_KNOWN_MACHINES: Dict[str, str] = {"arm64": "arm64", "aarch64": "arm64", "arm": "arm", "x86_64": "x64"}


class PageInfo:
    """Where the next page comes from: a full `url`, extra query `params`, or extra `json` body fields.

    Exactly one of them is set.
    """

    url: URL | NotGiven
    params: Query | NotGiven
    json: Body | NotGiven

    @overload
    def __init__(self, *, url: URL) -> None: ...

    @overload
    def __init__(self, *, params: Query) -> None: ...

    @overload
    def __init__(self, *, json: Body) -> None: ...

    def __init__(
        self,
        *,
        url: URL | NotGiven = not_given,
        json: Body | NotGiven = not_given,
        params: Query | NotGiven = not_given,
    ) -> None:
        self.url = url
        self.json = json
        self.params = params

    @override
    def __repr__(self) -> str:
        name = self.__class__.__name__
        if self.url:
            return f"{name}(url={self.url})"
        if self.json:
            return f"{name}(json={self.json})"
        return f"{name}(params={self.params})"


class BasePage(GenericModel, Generic[_T]):
    """What every page class provides, whichever pagination scheme it follows.

    A scheme's page class lists its items in `_get_page_items` and says where the next page is in
    `next_page_info`; `None` there means this is the last page.
    """

    _options: FinalRequestOptions = PrivateAttr()
    _model: Type[_T] = PrivateAttr()

    def has_next_page(self) -> bool:
        if not self._get_page_items():
            return False
        return self.next_page_info() is not None

    def next_page_info(self) -> Optional[PageInfo]: ...

    def _get_page_items(self) -> Iterable[_T]:  # type: ignore[empty-body]
        ...

    def _params_from_url(self, url: URL) -> httpx.QueryParams:
        return httpx.QueryParams(cast(Any, self._options.params)).merge(url.params)

    def _info_to_options(self, info: PageInfo) -> FinalRequestOptions:
        options = model_copy(self._options)
        # The next page is fetched and parsed as a plain call, even when this one was raw.
        options._strip_raw_response_header()
        if is_given(info.params):
            options.params = {**options.params, **info.params}
        elif is_given(info.url):
            next_url = info.url.copy_with(params=self._params_from_url(info.url))
            options.params = dict(next_url.params)
            options.url = str(next_url)
        elif is_given(info.json):
            options.json_data = _merge_page_json(options.json_data, info.json)
        else:
            raise ValueError("Unexpected PageInfo state")
        return options


def _merge_page_json(current: object, extra: Body) -> Body:
    """The request body with the next page's fields laid over it; both must be mappings."""
    if not is_mapping(extra):
        raise TypeError("Pagination is only supported with mappings")
    if not current:
        return {**extra}
    if not is_mapping(current):
        raise TypeError("Pagination is only supported with mappings")
    return {**current, **extra}


def _no_next_page() -> RuntimeError:
    return RuntimeError(
        "No next page expected; please check `.has_next_page()` before calling `.get_next_page()`."
    )


class BaseSyncPage(BasePage[_T], Generic[_T]):
    _client: SyncAPIClient = pydantic.PrivateAttr()

    def _set_private_attributes(self, client: SyncAPIClient, model: Type[_T], options: FinalRequestOptions) -> None:
        if not PYDANTIC_V1 and getattr(self, "__pydantic_private__", None) is None:
            self.__pydantic_private__ = {}
        self._model = model
        self._client = client
        self._options = options

    # Iterating a page yields its items, across every following page. Pydantic's own `__iter__`
    # yields field pairs for `dict(model)`; that use is given up here, and `model.dict()` still works.
    def __iter__(self) -> Iterator[_T]:  # type: ignore
        for page in self.iter_pages():
            yield from page._get_page_items()

    def iter_pages(self: SyncPageT) -> Iterator[SyncPageT]:
        page = self
        yield page
        while page.has_next_page():
            page = page.get_next_page()
            yield page

    def get_next_page(self: SyncPageT) -> SyncPageT:
        info = self.next_page_info()
        if not info:
            raise _no_next_page()
        return self._client._request_api_list(self._model, page=self.__class__, options=self._info_to_options(info))


class AsyncPaginator(Generic[_T, AsyncPageT]):
    """The first page of an async list call: await it for that page, or `async for` over every item."""

    def __init__(
        self,
        client: AsyncAPIClient,
        options: FinalRequestOptions,
        page_cls: Type[AsyncPageT],
        model: Type[_T],
    ) -> None:
        self._model = model
        self._client = client
        self._options = options
        self._page_cls = page_cls

    def __await__(self) -> Generator[Any, None, AsyncPageT]:
        return self._get_page().__await__()

    async def _get_page(self) -> AsyncPageT:
        def attach(page: AsyncPageT) -> AsyncPageT:
            page._set_private_attributes(model=self._model, options=self._options, client=self._client)
            return page

        self._options.post_parser = attach
        return await self._client.request(self._page_cls, self._options)

    async def __aiter__(self) -> AsyncIterator[_T]:
        page = cast(AsyncPageT, await self)  # type: ignore
        async for item in page:
            yield item


class BaseAsyncPage(BasePage[_T], Generic[_T]):
    _client: AsyncAPIClient = pydantic.PrivateAttr()

    def _set_private_attributes(self, model: Type[_T], client: AsyncAPIClient, options: FinalRequestOptions) -> None:
        if not PYDANTIC_V1 and getattr(self, "__pydantic_private__", None) is None:
            self.__pydantic_private__ = {}
        self._model = model
        self._client = client
        self._options = options

    async def __aiter__(self) -> AsyncIterator[_T]:
        async for page in self.iter_pages():
            for item in page._get_page_items():
                yield item

    async def iter_pages(self: AsyncPageT) -> AsyncIterator[AsyncPageT]:
        page = self
        yield page
        while page.has_next_page():
            page = await page.get_next_page()
            yield page

    async def get_next_page(self: AsyncPageT) -> AsyncPageT:
        info = self.next_page_info()
        if not info:
            raise _no_next_page()
        return await self._client._request_api_list(
            self._model, page=self.__class__, options=self._info_to_options(info)
        )


_HttpxClientT = TypeVar("_HttpxClientT", bound=Union[httpx.Client, httpx.AsyncClient])
_DefaultStreamT = TypeVar("_DefaultStreamT", bound=Union[Stream[Any], AsyncStream[Any]])


class BaseClient(Generic[_HttpxClientT, _DefaultStreamT]):
    _client: _HttpxClientT
    _version: str
    _base_url: URL
    max_retries: int
    timeout: Union[float, Timeout, None]
    _strict_response_validation: bool
    _idempotency_header: str | None
    # A client that sets it sends no `X-Stainless-*` header (`omit_stainless_headers`).
    _omit_stainless_headers: bool = False
    _default_stream_cls: type[_DefaultStreamT] | None = None

    def __init__(
        self,
        *,
        version: str,
        base_url: str | URL,
        _strict_response_validation: bool,
        max_retries: int = DEFAULT_MAX_RETRIES,
        timeout: float | Timeout | None = DEFAULT_TIMEOUT,
        custom_headers: Mapping[str, str] | None = None,
        custom_query: Mapping[str, object] | None = None,
    ) -> None:
        if max_retries is None:  # pyright: ignore[reportUnnecessaryComparison]
            raise TypeError(
                "max_retries cannot be None. If you want to disable retries, pass `0`; if you want unlimited retries, pass `math.inf` or a very high number; if you want the default behavior, pass `_stainlex_pkg.DEFAULT_MAX_RETRIES`"
            )
        self._version = version
        self._base_url = self._enforce_trailing_slash(URL(base_url))
        self.max_retries = max_retries
        self.timeout = timeout
        self._custom_headers = custom_headers or {}
        self._custom_query = custom_query or {}
        self._strict_response_validation = _strict_response_validation
        self._idempotency_header = None
        self._platform: Platform | None = None

    def _enforce_trailing_slash(self, url: URL) -> URL:
        if url.raw_path.endswith(b"/"):
            return url
        return url.copy_with(raw_path=url.raw_path + b"/")

    def _make_status_error_from_response(self, response: httpx.Response) -> APIStatusError:
        """Builds the status error for a failed response from whatever of its body can still be read."""
        body: object = None
        err_msg = f"Error code: {response.status_code}"
        # A response closed before it was read (an event hook raised, say) has no body to report.
        if not response.is_closed or response.is_stream_consumed:
            text = response.text.strip()
            body = text
            try:
                body = json.loads(text)
                err_msg = f"Error code: {response.status_code} - {body}"
            except Exception:
                err_msg = text or err_msg
        return self._make_status_error(err_msg, body=body, response=response)

    def _make_status_error(
        self,
        err_msg: str,
        *,
        body: object,
        response: httpx.Response,
    ) -> _exceptions.APIStatusError:
        raise NotImplementedError()

    def _build_headers(self, options: FinalRequestOptions, *, retries_taken: int = 0) -> httpx.Headers:
        """The headers of one attempt: the client's, the call's, then the retry and timeout headers."""
        call_headers = options.headers or {}
        merged = _merge_mappings(self.default_headers, call_headers)
        self._validate_headers(merged, call_headers)
        headers = httpx.Headers(merged)

        idempotency_header = self._idempotency_header
        if idempotency_header and options.idempotency_key and idempotency_header not in headers:
            headers[idempotency_header] = options.idempotency_key

        if self._omit_stainless_headers:
            return headers
        # The call's own headers decide, `Omit` included, so a caller can replace or drop either one.
        named_by_call = {name.lower() for name in call_headers}
        if "x-stainless-retry-count" not in named_by_call:
            headers["x-stainless-retry-count"] = str(retries_taken)
        if "x-stainless-read-timeout" not in named_by_call:
            read_timeout = self._read_timeout(options)
            if read_timeout is not None:
                headers["x-stainless-read-timeout"] = str(read_timeout)
        return headers

    def _read_timeout(self, options: FinalRequestOptions) -> float | None:
        """The read timeout this call will use: its own, else the client's."""
        timeout = self.timeout if isinstance(options.timeout, NotGiven) else options.timeout
        return timeout.read if isinstance(timeout, Timeout) else timeout

    def _prepare_url(self, url: str) -> URL:
        """The call's URL: a relative one is resolved under `base_url`, an absolute one is kept."""
        call_url = URL(url)
        if not call_url.is_relative_url:
            return call_url
        return self.base_url.copy_with(raw_path=self.base_url.raw_path + call_url.raw_path.lstrip(b"/"))

    def _build_request(self, options: FinalRequestOptions, *, retries_taken: int = 0) -> httpx.Request:
        if log.isEnabledFor(logging.DEBUG):
            # Pydantic v1 cannot dump every `content` type, so v1 leaves it out of the log line.
            log.debug(
                "Request options: %s",
                model_dump(options, exclude_unset=True, exclude={"content"} if PYDANTIC_V1 else {}),
            )
        headers = self._build_headers(options, retries_taken=retries_taken)
        json_data = self._json_with_extra_body(options)
        files = options.files
        extra: Dict[str, Any] = {}
        if _is_multipart(headers):
            files = self._prepare_multipart(headers, json_data, files, extra)

        url, params = self._split_url_query(self._prepare_url(options.url), _merge_mappings(self.default_query, options.params))
        if "_" in url.host:
            # httpx refuses an SNI name with underscores, so the TLS handshake gets a hyphenated one.
            extra["extensions"] = {"sni_hostname": url.host.replace("_", "-")}

        if options.method.lower() == "get":
            headers.pop("Content-Type", None)
            extra.pop("data", None)
        else:
            extra.update(self._body_arguments(options, json_data, files))

        return self._client.build_request(  # pyright: ignore[reportUnknownMemberType]
            headers=headers,
            timeout=self.timeout if isinstance(options.timeout, NotGiven) else options.timeout,
            method=options.method,
            url=url,
            params=self.qs.stringify(cast(Mapping[str, Any], params)) if params else None,
            **extra,
        )

    def _json_with_extra_body(self, options: FinalRequestOptions) -> Body | None:
        """The JSON body, with the caller's `extra_body` merged into it."""
        json_data = options.json_data
        extra_json = options.extra_json
        if extra_json is None:
            return json_data
        if json_data is None:
            return cast(Body, extra_json)
        if is_mapping(json_data):
            return _merge_mappings(json_data, extra_json)
        raise RuntimeError(f"Unexpected JSON data type, {type(json_data)}, cannot merge with `extra_body`")

    def _prepare_multipart(
        self,
        headers: httpx.Headers,
        json_data: Body | None,
        files: HttpxRequestFiles | None,
        extra: Dict[str, Any],
    ) -> HttpxRequestFiles | None:
        """Readies a multipart call: httpx writes the boundary, and the JSON fields become form fields.

        The content type is dropped unless the caller fixed its boundary. httpx sends multipart only
        when `files` is truthy, so a call without files gets an always-true empty mapping.
        """
        if "boundary" not in headers["Content-Type"]:
            headers.pop("Content-Type")
        if json_data:
            if not is_dict(json_data):
                raise TypeError(
                    f"Expected query input to be a dictionary for multipart requests but got {type(json_data)} instead."
                )
            extra["data"] = self._serialize_multipartform(json_data)
        return files if files else cast(HttpxRequestFiles, ForceMultipartDict())

    @staticmethod
    def _split_url_query(url: URL, params: Dict[str, object]) -> Tuple[URL, Dict[str, object]]:
        """Moves a query written into the call's URL into the params, behind which it yields."""
        if not params or not url.query:
            return url, params
        return url.copy_with(raw_path=url.raw_path.split(b"?", 1)[0]), {**dict(url.params.items()), **params}

    @staticmethod
    def _body_arguments(
        options: FinalRequestOptions, json_data: Body | None, files: HttpxRequestFiles | None
    ) -> Dict[str, Any]:
        """The httpx body arguments of a call that may carry a body: raw content, or JSON, and files."""
        content = options.content
        if content is not None and json_data is not None:
            raise TypeError("Passing both `content` and `json_data` is not supported")
        if content is not None and files is not None:
            raise TypeError("Passing both `content` and `files` is not supported")
        arguments: Dict[str, Any] = {"files": files}
        if content is not None:
            arguments["content"] = content
        elif isinstance(json_data, bytes):
            arguments["content"] = json_data
        elif not files:
            # With files, the JSON fields already travel as form data; `content` would override them.
            arguments["content"] = openapi_dumps(json_data) if is_given(json_data) and json_data is not None else None
        return arguments

    def _serialize_multipartform(self, data: Mapping[object, object]) -> Dict[str, object]:
        """The form fields of a multipart body; a key that repeats (an array) carries a list of values."""
        fields: Dict[str, object] = {}
        for key, value in self.qs.stringify_items(data, array_format="brackets"):  # type: ignore
            if key not in fields:
                fields[key] = value
                continue
            present = fields[key]
            if is_list(present):
                present.append(value)
            else:
                fields[key] = [present, value]
        return fields

    def _maybe_override_cast_to(self, cast_to: type[ResponseT], options: FinalRequestOptions) -> type[ResponseT]:
        """The type to parse into: the one a response wrapper put in the internal override header,
        else `cast_to`. The header is taken out of a copy of the headers, so the caller's are not changed."""
        if not is_given(options.headers):
            return cast_to
        headers = dict(options.headers)
        override_cast_to = headers.pop(OVERRIDE_CAST_TO_HEADER, not_given)
        if not is_given(override_cast_to):
            return cast_to
        options.headers = headers
        return cast(Type[ResponseT], override_cast_to)

    def _should_stream_response_body(self, request: httpx.Request) -> bool:
        """Whether a streaming response wrapper asked for the body to be left unread."""
        return request.headers.get(RAW_RESPONSE_HEADER) == "stream"  # type: ignore[no-any-return]

    def _process_response_data(
        self,
        *,
        data: object,
        cast_to: type[ResponseT],
        response: httpx.Response,
    ) -> ResponseT:
        """Builds decoded response data as `cast_to`: validated under strict response validation,
        else built loosely, so data the SDK does not expect still comes through."""
        if data is None:
            return cast(ResponseT, None)
        if cast_to is object:
            return cast(ResponseT, data)
        try:
            if inspect.isclass(cast_to) and issubclass(cast_to, ModelBuilderProtocol):
                return cast(ResponseT, cast_to.build(response=response, data=data))
            if self._strict_response_validation:
                return cast(ResponseT, validate_type(type_=cast_to, value=data))
            return cast(ResponseT, construct_type(type_=cast_to, value=data))
        except pydantic.ValidationError as err:
            raise APIResponseValidationError(response=response, body=data) from err

    def _response_as_named(
        self,
        *,
        required_base: type[BaseAPIResponse[Any]],
        cast_to: Type[ResponseT],
        response_args: Dict[str, Any],
    ) -> object | None:
        """The response when `cast_to` names what to return rather than what to parse: a response
        class (from a raw or streaming wrapper), built unparsed, or `httpx.Response` itself. `None`
        when `cast_to` is a type to parse into."""
        response: httpx.Response = response_args["raw"]
        origin = get_origin(cast_to) or cast_to
        # While a body is read as events, `cast_to` is the event type, so a response class there is
        # honoured only on a raw call.
        is_named_class = inspect.isclass(origin) and issubclass(origin, BaseAPIResponse)
        if is_named_class and (not response_args["stream"] or bool(response.request.headers.get(RAW_RESPONSE_HEADER))):
            if not issubclass(origin, required_base):
                raise TypeError(f"API Response types must subclass {required_base}; Received {origin}")
            response_cls = cast("type[BaseAPIResponse[Any]]", cast_to)
            return response_cls(cast_to=extract_response_type(response_cls), **response_args)
        if cast_to == httpx.Response:
            return response
        return None

    def _make_sse_decoder(self) -> SSEDecoder | SSEBytesDecoder:
        return SSEDecoder()

    @property
    def qs(self) -> Querystring:
        return Querystring()

    @property
    def custom_auth(self) -> httpx.Auth | None:
        return None

    @property
    def auth_headers(self) -> dict[str, str]:
        return {}

    @property
    def default_headers(self) -> dict[str, str | Omit]:
        return {
            "Accept": "application/json",
            "Content-Type": "application/json",
            "User-Agent": self.user_agent,
            **self.platform_headers(),
            **self.auth_headers,
            **self._custom_headers,
        }

    @property
    def default_query(self) -> dict[str, object]:
        return {**self._custom_query}

    def _validate_headers(
        self,
        headers: Headers,  # noqa: ARG002
        custom_headers: Headers,  # noqa: ARG002
    ) -> None:
        """Checks the merged headers before a request is built. A client may override it; here it accepts all."""
        return

    @property
    def user_agent(self) -> str:
        return f"{self.__class__.__name__}/Python {self._version}"

    @property
    def base_url(self) -> URL:
        return self._base_url

    @base_url.setter
    def base_url(self, url: URL | str) -> None:
        self._base_url = self._enforce_trailing_slash(url if isinstance(url, URL) else URL(url))

    def platform_headers(self) -> Dict[str, str]:
        if self._omit_stainless_headers:
            return {}
        # The cache sits on a module function: `lru_cache` on a method would keep every client alive.
        return platform_headers(self._version, platform=self._platform)

    def _parse_retry_after_header(self, response_headers: Optional[httpx.Headers] = None) -> float | None:
        """How many seconds the server asked us to wait, or `None` when it did not say.

        `retry-after-ms` (milliseconds) is read first, then `retry-after`, as seconds or as an HTTP date.
        """
        if response_headers is None:
            return None
        milliseconds = _to_float(response_headers.get("retry-after-ms", None))
        if milliseconds is not None:
            return milliseconds / 1000
        retry_after = response_headers.get("retry-after")
        if retry_after is None:
            return None
        seconds = _to_float(retry_after)
        if seconds is not None:
            return seconds
        retry_date = email.utils.parsedate_tz(retry_after)
        if retry_date is None:
            return None
        return float(email.utils.mktime_tz(retry_date) - time.time())

    def _calculate_retry_timeout(
        self,
        remaining_retries: int,
        options: FinalRequestOptions,
        response_headers: Optional[httpx.Headers] = None,
    ) -> float:
        """Seconds to wait before the next attempt.

        A server-requested wait above zero and up to a minute is honoured as it is. Otherwise the wait
        doubles per retry from `INITIAL_RETRY_DELAY` up to `MAX_RETRY_DELAY`, and a random jitter
        shortens it by up to a quarter.
        """
        retry_after = self._parse_retry_after_header(response_headers)
        if retry_after is not None and 0 < retry_after <= _MAX_RETRY_AFTER_SECONDS:
            return retry_after

        # The exponent is bounded so `pow` cannot overflow on a very large retry budget.
        retries_taken = min(options.get_max_retries(self.max_retries) - remaining_retries, 1000)
        backoff = min(INITIAL_RETRY_DELAY * pow(2.0, retries_taken), MAX_RETRY_DELAY)
        return max(backoff * (1 - 0.25 * random()), 0)

    def _should_retry(self, response: httpx.Response) -> bool:
        # `x-should-retry` is not a standard header; when the server sends it, it decides.
        should_retry_header = response.headers.get("x-should-retry")
        if should_retry_header == "true":
            log.debug("Retrying as header `x-should-retry` is set to `true`")
            return True
        if should_retry_header == "false":
            log.debug("Not retrying as header `x-should-retry` is set to `false`")
            return False

        # Request timeout, lock conflict, rate limit, or any server error.
        if response.status_code in _RETRYABLE_STATUS_CODES or response.status_code >= 500:
            log.debug("Retrying due to status code %i", response.status_code)
            return True

        log.debug("Not retrying")
        return False

    def _idempotency_key(self) -> str:
        return f"stainless-python-retry-{uuid.uuid4()}"

    def _first_attempt_options(self, options: FinalRequestOptions) -> FinalRequestOptions:
        """A copy of the call's options that every attempt starts from, with its idempotency key fixed.

        Each attempt copies it again, so a hook that changes one attempt's options cannot leak into
        the next. A non-GET call without a key gets one here, so every retry sends the same key.
        """
        first = model_copy(options)
        if first.idempotency_key is None and first.method.lower() != "get":
            first.idempotency_key = self._idempotency_key()
        return first

    def _send_args(self, options: FinalRequestOptions) -> HttpxSendArgs:
        """The per-call arguments to httpx's `send`: the custom auth and the redirect choice."""
        send_args: HttpxSendArgs = {}
        if self.custom_auth is not None:
            send_args["auth"] = self.custom_auth
        if options.follow_redirects is not None:
            send_args["follow_redirects"] = options.follow_redirects
        return send_args

    def _retry_delay(self, *, retries_taken: int, max_retries: int, options: FinalRequestOptions, response: httpx.Response | None) -> float:
        """Logs the retry about to happen and returns how long to wait for it."""
        remaining_retries = max_retries - retries_taken
        if remaining_retries == 1:
            log.debug("1 retry left")
        else:
            log.debug("%i retries left", remaining_retries)
        timeout = self._calculate_retry_timeout(remaining_retries, options, response.headers if response else None)
        log.info("Retrying request to %s in %f seconds", options.url, timeout)
        return timeout

    @staticmethod
    def _log_response(request: httpx.Request, response: httpx.Response) -> None:
        log.debug(
            'HTTP Response: %s %s "%i %s" %s',
            request.method,
            request.url,
            response.status_code,
            response.reason_phrase,
            response.headers,
        )

    @staticmethod
    def _log_send_failure(error: Exception) -> None:
        """Logs a failed send, with its traceback; called while the send's exception is being handled."""
        if isinstance(error, httpx.TimeoutException):
            log.debug("Encountered httpx.TimeoutException", exc_info=True)
        else:
            log.debug("Encountered Exception", exc_info=True)

    @staticmethod
    def _has_error_status(response: httpx.Response) -> bool:
        """Whether httpx counts the response as an error (any non-2xx); if so, it is logged with httpx's error."""
        try:
            response.raise_for_status()
        except httpx.HTTPStatusError:
            log.debug("Encountered httpx.HTTPStatusError", exc_info=True)
            return True
        return False

    @staticmethod
    def _transport_error(error: Exception, request: httpx.Request) -> APIConnectionError:
        """The error a failed send ends in once no retry is left: a timeout, or any other connection failure."""
        if isinstance(error, httpx.TimeoutException):
            log.debug("Raising timeout error")
            return APITimeoutError(request=request)
        log.debug("Raising connection error")
        return APIConnectionError(request=request)


def _to_float(value: str | None) -> float | None:
    if value is None:
        return None
    try:
        return float(value)
    except ValueError:
        return None


def _is_multipart(headers: httpx.Headers) -> bool:
    content_type = headers.get("Content-Type")
    return content_type is not None and content_type.startswith("multipart/form-data")


def _check_body_arguments(body: Body | None, content: object, files: RequestFiles | None = None) -> None:
    """Refuses a body given twice, and warns that raw bytes belong in `content`, not `body`."""
    if body is not None and content is not None:
        raise TypeError("Passing both `body` and `content` is not supported")
    if files is not None and content is not None:
        raise TypeError("Passing both `files` and `content` is not supported")
    if isinstance(body, bytes):
        # Level 3 points the warning at the code that called the client's verb method.
        warnings.warn(
            "Passing raw bytes as `body` is deprecated and will be removed in a future version. "
            "Please pass raw bytes via the `content` parameter instead.",
            DeprecationWarning,
            stacklevel=3,
        )


def _apply_default_timeout(timeout: float | Timeout | None | NotGiven, http_client: httpx.Client | httpx.AsyncClient | None) -> float | Timeout | None:
    """The client's timeout when none is given: a custom HTTP client's own, if it moved off httpx's default.

    The check compares values, so a custom client set to exactly httpx's default looks unset.
    """
    if is_given(timeout):
        return timeout
    if http_client and http_client.timeout != HTTPX_DEFAULT_TIMEOUT:
        return http_client.timeout
    return DEFAULT_TIMEOUT


def _httpx_client_options(kwargs: Dict[str, Any]) -> Dict[str, Any]:
    """httpx client arguments with the SDK's timeout, connection limits and redirect-following as defaults."""
    kwargs.setdefault("timeout", DEFAULT_TIMEOUT)
    kwargs.setdefault("limits", DEFAULT_CONNECTION_LIMITS)
    kwargs.setdefault("follow_redirects", True)
    return kwargs


class _DefaultHttpxClient(httpx.Client):
    def __init__(self, **kwargs: Any) -> None:
        super().__init__(**_httpx_client_options(kwargs))


if TYPE_CHECKING:
    DefaultHttpxClient = httpx.Client
    """`httpx.Client` with this SDK's own defaults: its timeout, connection limits and redirect-following.

    Build a custom `http_client` from it to keep those defaults; a plain `httpx.Client` has httpx's.
    """
else:
    DefaultHttpxClient = _DefaultHttpxClient


class SyncHttpxClientWrapper(DefaultHttpxClient):
    def __del__(self) -> None:
        if self.is_closed:
            return
        try:
            self.close()
        except Exception:
            pass


class SyncAPIClient(BaseClient[httpx.Client, Stream[Any]]):
    _client: httpx.Client
    _default_stream_cls: type[Stream[Any]] | None = None

    def __init__(
        self,
        *,
        version: str,
        base_url: str | URL,
        max_retries: int = DEFAULT_MAX_RETRIES,
        timeout: float | Timeout | None | NotGiven = not_given,
        http_client: httpx.Client | None = None,
        custom_headers: Mapping[str, str] | None = None,
        custom_query: Mapping[str, object] | None = None,
        _strict_response_validation: bool,
    ) -> None:
        timeout = _apply_default_timeout(timeout, http_client)
        if http_client is not None and not isinstance(http_client, httpx.Client):  # pyright: ignore[reportUnnecessaryIsInstance]
            raise TypeError(
                f"Invalid `http_client` argument; Expected an instance of `httpx.Client` but got {type(http_client)}"
            )
        super().__init__(
            version=version,
            timeout=timeout,
            base_url=base_url,
            max_retries=max_retries,
            custom_query=custom_query,
            custom_headers=custom_headers,
            _strict_response_validation=_strict_response_validation,
        )
        self._client = http_client or SyncHttpxClientWrapper(base_url=base_url, timeout=timeout)

    def is_closed(self) -> bool:
        return self._client.is_closed

    def close(self) -> None:
        """Closes the underlying HTTP client. The client cannot send requests afterwards."""
        # Construction may have failed before `_client` was set.
        if hasattr(self, "_client"):
            self._client.close()

    def __enter__(self: _T) -> _T:
        return self

    def __exit__(
        self,
        exc_type: type[BaseException] | None,
        exc: BaseException | None,
        exc_tb: TracebackType | None,
    ) -> None:
        self.close()

    def _prepare_options(
        self,
        options: FinalRequestOptions,  # noqa: ARG002
    ) -> FinalRequestOptions:
        """A hook to adjust one attempt's options before its request is built."""
        return options

    def _prepare_request(
        self,
        request: httpx.Request,  # noqa: ARG002
    ) -> None:
        """A hook to adjust a built request before it is sent, such as a header derived from its URL."""
        return None

    @overload
    def request(
        self,
        cast_to: Type[ResponseT],
        options: FinalRequestOptions,
        *,
        stream: Literal[True],
        stream_cls: type[_StreamT],
    ) -> _StreamT: ...

    @overload
    def request(
        self,
        cast_to: Type[ResponseT],
        options: FinalRequestOptions,
        *,
        stream: Literal[False] = False,
    ) -> ResponseT: ...

    @overload
    def request(
        self,
        cast_to: Type[ResponseT],
        options: FinalRequestOptions,
        *,
        stream: bool = False,
        stream_cls: type[_StreamT] | None = None,
    ) -> ResponseT | _StreamT: ...

    def request(
        self,
        cast_to: Type[ResponseT],
        options: FinalRequestOptions,
        *,
        stream: bool = False,
        stream_cls: type[_StreamT] | None = None,
    ) -> ResponseT | _StreamT:
        """Sends the call, retrying as `_should_retry` allows, and returns its response as the call
        asked for it: parsed, raw, or read as a stream of events.

        It makes at most `max_retries + 1` attempts. Once none is left, a timeout raises
        `APITimeoutError`, any other send failure `APIConnectionError`, and an error status the status
        error `_make_status_error` picks.
        """
        cast_to = self._maybe_override_cast_to(cast_to, options)
        first_options = self._first_attempt_options(options)
        max_retries = first_options.get_max_retries(self.max_retries)
        response: httpx.Response | None = None
        retries_taken = 0
        for retries_taken in range(max_retries + 1):
            options = self._prepare_options(model_copy(first_options))
            has_retry_left = retries_taken < max_retries
            request = self._build_request(options, retries_taken=retries_taken)
            self._prepare_request(request)
            log.debug("Sending HTTP Request: %s %s", request.method, request.url)

            response = None
            try:
                response = self._client.send(
                    request,
                    stream=stream or self._should_stream_response_body(request=request),
                    **self._send_args(options),
                )
            except Exception as err:
                self._log_send_failure(err)
                if not has_retry_left:
                    raise self._transport_error(err, request) from err
                self._sleep_for_retry(retries_taken=retries_taken, max_retries=max_retries, options=first_options, response=None)
                continue

            self._log_response(request, response)
            if not self._has_error_status(response):
                break
            if has_retry_left and self._should_retry(response):
                response.close()
                self._sleep_for_retry(retries_taken=retries_taken, max_retries=max_retries, options=first_options, response=response)
                continue
            if not response.is_closed:
                response.read()
            log.debug("Re-raising status error")
            raise self._make_status_error_from_response(response) from None

        assert response is not None, "could not resolve response (should never happen)"
        return self._process_response(
            cast_to=cast_to,
            options=options,
            response=response,
            stream=stream,
            stream_cls=stream_cls,
            retries_taken=retries_taken,
        )

    def _process_response(
        self,
        *,
        cast_to: Type[ResponseT],
        options: FinalRequestOptions,
        response: httpx.Response,
        stream: bool,
        stream_cls: type[Stream[Any]] | type[AsyncStream[Any]] | None,
        retries_taken: int = 0,
    ) -> ResponseT:
        """The successful response as the call asked for it: the response class or `httpx.Response`
        it named, the unparsed `APIResponse` on a raw call, else the parsed body."""
        response_args: Dict[str, Any] = dict(
            raw=response, client=self, stream=stream, stream_cls=stream_cls, options=options, retries_taken=retries_taken
        )
        named = self._response_as_named(required_base=APIResponse, cast_to=cast_to, response_args=response_args)
        if named is not None:
            return cast(ResponseT, named)
        api_response = APIResponse(cast_to=cast("type[ResponseT]", cast_to), **response_args)  # pyright: ignore[reportUnnecessaryCast]
        if bool(response.request.headers.get(RAW_RESPONSE_HEADER)):
            return cast(ResponseT, api_response)
        return api_response.parse()

    def _sleep_for_retry(
        self, *, retries_taken: int, max_retries: int, options: FinalRequestOptions, response: httpx.Response | None
    ) -> None:
        time.sleep(self._retry_delay(retries_taken=retries_taken, max_retries=max_retries, options=options, response=response))

    def _request_api_list(self, model: Type[object], page: Type[SyncPageT], options: FinalRequestOptions) -> SyncPageT:
        def attach(fetched: SyncPageT) -> SyncPageT:
            fetched._set_private_attributes(client=self, model=model, options=options)
            return fetched

        options.post_parser = attach
        return self.request(page, options, stream=False)

    @overload
    def get(
        self,
        path: str,
        *,
        cast_to: Type[ResponseT],
        options: RequestOptions = {},
        stream: Literal[False] = False,
    ) -> ResponseT: ...

    @overload
    def get(
        self,
        path: str,
        *,
        cast_to: Type[ResponseT],
        options: RequestOptions = {},
        stream: Literal[True],
        stream_cls: type[_StreamT],
    ) -> _StreamT: ...

    @overload
    def get(
        self,
        path: str,
        *,
        cast_to: Type[ResponseT],
        options: RequestOptions = {},
        stream: bool,
        stream_cls: type[_StreamT] | None = None,
    ) -> ResponseT | _StreamT: ...

    def get(
        self,
        path: str,
        *,
        cast_to: Type[ResponseT],
        options: RequestOptions = {},
        stream: bool = False,
        stream_cls: type[_StreamT] | None = None,
    ) -> ResponseT | _StreamT:
        opts = FinalRequestOptions.construct(method="get", url=path, **options)
        return cast(ResponseT, self.request(cast_to, opts, stream=stream, stream_cls=stream_cls))

    @overload
    def post(
        self,
        path: str,
        *,
        cast_to: Type[ResponseT],
        body: Body | None = None,
        content: BinaryTypes | None = None,
        options: RequestOptions = {},
        files: RequestFiles | None = None,
        stream: Literal[False] = False,
    ) -> ResponseT: ...

    @overload
    def post(
        self,
        path: str,
        *,
        cast_to: Type[ResponseT],
        body: Body | None = None,
        content: BinaryTypes | None = None,
        options: RequestOptions = {},
        files: RequestFiles | None = None,
        stream: Literal[True],
        stream_cls: type[_StreamT],
    ) -> _StreamT: ...

    @overload
    def post(
        self,
        path: str,
        *,
        cast_to: Type[ResponseT],
        body: Body | None = None,
        content: BinaryTypes | None = None,
        options: RequestOptions = {},
        files: RequestFiles | None = None,
        stream: bool,
        stream_cls: type[_StreamT] | None = None,
    ) -> ResponseT | _StreamT: ...

    def post(
        self,
        path: str,
        *,
        cast_to: Type[ResponseT],
        body: Body | None = None,
        content: BinaryTypes | None = None,
        options: RequestOptions = {},
        files: RequestFiles | None = None,
        stream: bool = False,
        stream_cls: type[_StreamT] | None = None,
    ) -> ResponseT | _StreamT:
        _check_body_arguments(body, content, files)
        return self._send_with_body(
            "post", path, cast_to, body, content, files, options, stream=stream, stream_cls=stream_cls
        )

    def patch(
        self,
        path: str,
        *,
        cast_to: Type[ResponseT],
        body: Body | None = None,
        content: BinaryTypes | None = None,
        files: RequestFiles | None = None,
        options: RequestOptions = {},
    ) -> ResponseT:
        _check_body_arguments(body, content, files)
        return self._send_with_body("patch", path, cast_to, body, content, files, options)

    def put(
        self,
        path: str,
        *,
        cast_to: Type[ResponseT],
        body: Body | None = None,
        content: BinaryTypes | None = None,
        files: RequestFiles | None = None,
        options: RequestOptions = {},
    ) -> ResponseT:
        _check_body_arguments(body, content, files)
        return self._send_with_body("put", path, cast_to, body, content, files, options)

    def delete(
        self,
        path: str,
        *,
        cast_to: Type[ResponseT],
        body: Body | None = None,
        content: BinaryTypes | None = None,
        options: RequestOptions = {},
    ) -> ResponseT:
        _check_body_arguments(body, content)
        opts = FinalRequestOptions.construct(method="delete", url=path, json_data=body, content=content, **options)
        return self.request(cast_to, opts)

    def _send_with_body(
        self,
        method: str,
        path: str,
        cast_to: Type[ResponseT],
        body: Body | None,
        content: BinaryTypes | None,
        files: RequestFiles | None,
        options: RequestOptions,
        *,
        stream: bool = False,
        stream_cls: type[_StreamT] | None = None,
    ) -> ResponseT | _StreamT:
        """POST, PATCH and PUT, once their body arguments are checked: a JSON body, raw content or
        files. Only POST may stream its response."""
        opts = FinalRequestOptions.construct(
            method=method, url=path, json_data=body, content=content, files=to_httpx_files(files), **options
        )
        return cast(ResponseT, self.request(cast_to, opts, stream=stream, stream_cls=stream_cls))

    def get_api_list(
        self,
        path: str,
        *,
        model: Type[object],
        page: Type[SyncPageT],
        body: Body | None = None,
        options: RequestOptions = {},
        method: str = "get",
    ) -> SyncPageT:
        opts = FinalRequestOptions.construct(method=method, url=path, json_data=body, **options)
        return self._request_api_list(model, page, opts)


class _DefaultAsyncHttpxClient(httpx.AsyncClient):
    def __init__(self, **kwargs: Any) -> None:
        super().__init__(**_httpx_client_options(kwargs))


try:
    import httpx_aiohttp
except ImportError:

    class _DefaultAioHttpClient(httpx.AsyncClient):
        def __init__(self, **_kwargs: Any) -> None:
            raise RuntimeError("To use the aiohttp client you must have installed the package with the `aiohttp` extra")

else:

    class _DefaultAioHttpClient(httpx_aiohttp.HttpxAiohttpClient):  # type: ignore
        def __init__(self, **kwargs: Any) -> None:
            super().__init__(**_httpx_client_options(kwargs))


if TYPE_CHECKING:
    DefaultAsyncHttpxClient = httpx.AsyncClient
    """`httpx.AsyncClient` with this SDK's own defaults: its timeout, connection limits and redirect-following.

    Build a custom `http_client` from it to keep those defaults; a plain `httpx.AsyncClient` has httpx's.
    """

    DefaultAioHttpClient = httpx.AsyncClient
    """`httpx.AsyncClient` with the SDK's defaults, sending over `aiohttp` (the `aiohttp` extra)."""
else:
    DefaultAsyncHttpxClient = _DefaultAsyncHttpxClient
    DefaultAioHttpClient = _DefaultAioHttpClient


class AsyncHttpxClientWrapper(DefaultAsyncHttpxClient):
    def __del__(self) -> None:
        if self.is_closed:
            return
        # Closing needs a running loop; only asyncio's is supported here.
        try:
            asyncio.get_running_loop().create_task(self.aclose())
        except Exception:
            pass


class AsyncAPIClient(BaseClient[httpx.AsyncClient, AsyncStream[Any]]):
    _client: httpx.AsyncClient
    _default_stream_cls: type[AsyncStream[Any]] | None = None

    def __init__(
        self,
        *,
        version: str,
        base_url: str | URL,
        _strict_response_validation: bool,
        max_retries: int = DEFAULT_MAX_RETRIES,
        timeout: float | Timeout | None | NotGiven = not_given,
        http_client: httpx.AsyncClient | None = None,
        custom_headers: Mapping[str, str] | None = None,
        custom_query: Mapping[str, object] | None = None,
    ) -> None:
        timeout = _apply_default_timeout(timeout, http_client)
        if http_client is not None and not isinstance(http_client, httpx.AsyncClient):  # pyright: ignore[reportUnnecessaryIsInstance]
            raise TypeError(
                f"Invalid `http_client` argument; Expected an instance of `httpx.AsyncClient` but got {type(http_client)}"
            )
        super().__init__(
            version=version,
            base_url=base_url,
            timeout=timeout,
            max_retries=max_retries,
            custom_query=custom_query,
            custom_headers=custom_headers,
            _strict_response_validation=_strict_response_validation,
        )
        self._client = http_client or AsyncHttpxClientWrapper(base_url=base_url, timeout=timeout)

    def is_closed(self) -> bool:
        return self._client.is_closed

    async def close(self) -> None:
        """Closes the underlying HTTP client. The client cannot send requests afterwards."""
        await self._client.aclose()

    async def __aenter__(self: _T) -> _T:
        return self

    async def __aexit__(
        self,
        exc_type: type[BaseException] | None,
        exc: BaseException | None,
        exc_tb: TracebackType | None,
    ) -> None:
        await self.close()

    async def _prepare_options(
        self,
        options: FinalRequestOptions,  # noqa: ARG002
    ) -> FinalRequestOptions:
        """A hook to adjust one attempt's options before its request is built."""
        return options

    async def _prepare_request(
        self,
        request: httpx.Request,  # noqa: ARG002
    ) -> None:
        """A hook to adjust a built request before it is sent, such as a header derived from its URL."""
        return None

    @overload
    async def request(
        self,
        cast_to: Type[ResponseT],
        options: FinalRequestOptions,
        *,
        stream: Literal[False] = False,
    ) -> ResponseT: ...

    @overload
    async def request(
        self,
        cast_to: Type[ResponseT],
        options: FinalRequestOptions,
        *,
        stream: Literal[True],
        stream_cls: type[_AsyncStreamT],
    ) -> _AsyncStreamT: ...

    @overload
    async def request(
        self,
        cast_to: Type[ResponseT],
        options: FinalRequestOptions,
        *,
        stream: bool,
        stream_cls: type[_AsyncStreamT] | None = None,
    ) -> ResponseT | _AsyncStreamT: ...

    async def request(
        self,
        cast_to: Type[ResponseT],
        options: FinalRequestOptions,
        *,
        stream: bool = False,
        stream_cls: type[_AsyncStreamT] | None = None,
    ) -> ResponseT | _AsyncStreamT:
        """Sends the call, retrying as `_should_retry` allows, and returns its response as the call
        asked for it, as the sync client does. It makes at most `max_retries + 1` attempts and waits
        without blocking the event loop.
        """
        if self._platform is None:
            # Reading the platform can block on file IO, so it is read once, off the event loop.
            self._platform = await asyncify(get_platform)()

        cast_to = self._maybe_override_cast_to(cast_to, options)
        first_options = self._first_attempt_options(options)
        max_retries = first_options.get_max_retries(self.max_retries)
        response: httpx.Response | None = None
        retries_taken = 0
        for retries_taken in range(max_retries + 1):
            options = await self._prepare_options(model_copy(first_options))
            has_retry_left = retries_taken < max_retries
            request = self._build_request(options, retries_taken=retries_taken)
            await self._prepare_request(request)
            log.debug("Sending HTTP Request: %s %s", request.method, request.url)

            response = None
            try:
                response = await self._client.send(
                    request,
                    stream=stream or self._should_stream_response_body(request=request),
                    **self._send_args(options),
                )
            except Exception as err:
                self._log_send_failure(err)
                if not has_retry_left:
                    raise self._transport_error(err, request) from err
                await self._sleep_for_retry(retries_taken=retries_taken, max_retries=max_retries, options=first_options, response=None)
                continue

            self._log_response(request, response)
            if not self._has_error_status(response):
                break
            if has_retry_left and self._should_retry(response):
                await response.aclose()
                await self._sleep_for_retry(retries_taken=retries_taken, max_retries=max_retries, options=first_options, response=response)
                continue
            if not response.is_closed:
                await response.aread()
            log.debug("Re-raising status error")
            raise self._make_status_error_from_response(response) from None

        assert response is not None, "could not resolve response (should never happen)"
        return await self._process_response(
            cast_to=cast_to,
            options=options,
            response=response,
            stream=stream,
            stream_cls=stream_cls,
            retries_taken=retries_taken,
        )

    async def _process_response(
        self,
        *,
        cast_to: Type[ResponseT],
        options: FinalRequestOptions,
        response: httpx.Response,
        stream: bool,
        stream_cls: type[Stream[Any]] | type[AsyncStream[Any]] | None,
        retries_taken: int = 0,
    ) -> ResponseT:
        """The successful response as the call asked for it, built as the sync client builds it,
        with `AsyncAPIResponse` in place of `APIResponse`."""
        response_args: Dict[str, Any] = dict(
            raw=response, client=self, stream=stream, stream_cls=stream_cls, options=options, retries_taken=retries_taken
        )
        named = self._response_as_named(required_base=AsyncAPIResponse, cast_to=cast_to, response_args=response_args)
        if named is not None:
            return cast(ResponseT, named)
        api_response = AsyncAPIResponse(cast_to=cast("type[ResponseT]", cast_to), **response_args)  # pyright: ignore[reportUnnecessaryCast]
        if bool(response.request.headers.get(RAW_RESPONSE_HEADER)):
            return cast(ResponseT, api_response)
        return await api_response.parse()

    async def _sleep_for_retry(
        self, *, retries_taken: int, max_retries: int, options: FinalRequestOptions, response: httpx.Response | None
    ) -> None:
        await anyio.sleep(self._retry_delay(retries_taken=retries_taken, max_retries=max_retries, options=options, response=response))

    def _request_api_list(
        self, model: Type[_T], page: Type[AsyncPageT], options: FinalRequestOptions
    ) -> AsyncPaginator[_T, AsyncPageT]:
        return AsyncPaginator(client=self, options=options, page_cls=page, model=model)

    @overload
    async def get(
        self,
        path: str,
        *,
        cast_to: Type[ResponseT],
        options: RequestOptions = {},
        stream: Literal[False] = False,
    ) -> ResponseT: ...

    @overload
    async def get(
        self,
        path: str,
        *,
        cast_to: Type[ResponseT],
        options: RequestOptions = {},
        stream: Literal[True],
        stream_cls: type[_AsyncStreamT],
    ) -> _AsyncStreamT: ...

    @overload
    async def get(
        self,
        path: str,
        *,
        cast_to: Type[ResponseT],
        options: RequestOptions = {},
        stream: bool,
        stream_cls: type[_AsyncStreamT] | None = None,
    ) -> ResponseT | _AsyncStreamT: ...

    async def get(
        self,
        path: str,
        *,
        cast_to: Type[ResponseT],
        options: RequestOptions = {},
        stream: bool = False,
        stream_cls: type[_AsyncStreamT] | None = None,
    ) -> ResponseT | _AsyncStreamT:
        opts = FinalRequestOptions.construct(method="get", url=path, **options)
        return await self.request(cast_to, opts, stream=stream, stream_cls=stream_cls)

    @overload
    async def post(
        self,
        path: str,
        *,
        cast_to: Type[ResponseT],
        body: Body | None = None,
        content: AsyncBinaryTypes | None = None,
        files: RequestFiles | None = None,
        options: RequestOptions = {},
        stream: Literal[False] = False,
    ) -> ResponseT: ...

    @overload
    async def post(
        self,
        path: str,
        *,
        cast_to: Type[ResponseT],
        body: Body | None = None,
        content: AsyncBinaryTypes | None = None,
        files: RequestFiles | None = None,
        options: RequestOptions = {},
        stream: Literal[True],
        stream_cls: type[_AsyncStreamT],
    ) -> _AsyncStreamT: ...

    @overload
    async def post(
        self,
        path: str,
        *,
        cast_to: Type[ResponseT],
        body: Body | None = None,
        content: AsyncBinaryTypes | None = None,
        files: RequestFiles | None = None,
        options: RequestOptions = {},
        stream: bool,
        stream_cls: type[_AsyncStreamT] | None = None,
    ) -> ResponseT | _AsyncStreamT: ...

    async def post(
        self,
        path: str,
        *,
        cast_to: Type[ResponseT],
        body: Body | None = None,
        content: AsyncBinaryTypes | None = None,
        files: RequestFiles | None = None,
        options: RequestOptions = {},
        stream: bool = False,
        stream_cls: type[_AsyncStreamT] | None = None,
    ) -> ResponseT | _AsyncStreamT:
        _check_body_arguments(body, content, files)
        return await self._send_with_body(
            "post", path, cast_to, body, content, files, options, stream=stream, stream_cls=stream_cls
        )

    async def patch(
        self,
        path: str,
        *,
        cast_to: Type[ResponseT],
        body: Body | None = None,
        content: AsyncBinaryTypes | None = None,
        files: RequestFiles | None = None,
        options: RequestOptions = {},
    ) -> ResponseT:
        _check_body_arguments(body, content, files)
        return await self._send_with_body("patch", path, cast_to, body, content, files, options)

    async def put(
        self,
        path: str,
        *,
        cast_to: Type[ResponseT],
        body: Body | None = None,
        content: AsyncBinaryTypes | None = None,
        files: RequestFiles | None = None,
        options: RequestOptions = {},
    ) -> ResponseT:
        _check_body_arguments(body, content, files)
        return await self._send_with_body("put", path, cast_to, body, content, files, options)

    async def delete(
        self,
        path: str,
        *,
        cast_to: Type[ResponseT],
        body: Body | None = None,
        content: AsyncBinaryTypes | None = None,
        options: RequestOptions = {},
    ) -> ResponseT:
        _check_body_arguments(body, content)
        opts = FinalRequestOptions.construct(method="delete", url=path, json_data=body, content=content, **options)
        return await self.request(cast_to, opts)

    async def _send_with_body(
        self,
        method: str,
        path: str,
        cast_to: Type[ResponseT],
        body: Body | None,
        content: AsyncBinaryTypes | None,
        files: RequestFiles | None,
        options: RequestOptions,
        *,
        stream: bool = False,
        stream_cls: type[_AsyncStreamT] | None = None,
    ) -> ResponseT | _AsyncStreamT:
        """POST, PATCH and PUT, once their body arguments are checked: a JSON body, raw content or
        files. Only POST may stream its response."""
        opts = FinalRequestOptions.construct(
            method=method, url=path, json_data=body, content=content, files=await async_to_httpx_files(files), **options
        )
        return await self.request(cast_to, opts, stream=stream, stream_cls=stream_cls)

    def get_api_list(
        self,
        path: str,
        *,
        model: Type[_T],
        page: Type[AsyncPageT],
        body: Body | None = None,
        options: RequestOptions = {},
        method: str = "get",
    ) -> AsyncPaginator[_T, AsyncPageT]:
        opts = FinalRequestOptions.construct(method=method, url=path, json_data=body, **options)
        return self._request_api_list(model, page, opts)


def make_request_options(
    *,
    query: Query | None = None,
    extra_headers: Headers | None = None,
    extra_query: Query | None = None,
    extra_body: Body | None = None,
    idempotency_key: str | None = None,
    timeout: float | httpx.Timeout | None | NotGiven = not_given,
    post_parser: PostParser | NotGiven = not_given,
    # @stainlex-slot requestSecurityOption
    security: List[Dict[str, List[str]]] | None = None,
    # @stainlex-slot-end
) -> RequestOptions:
    """Create a dict of type RequestOptions without keys of NotGiven values."""
    options: RequestOptions = {}
    if extra_headers is not None:
        options["headers"] = extra_headers
    if extra_body is not None:
        options["extra_json"] = cast(AnyMapping, extra_body)
    if query is not None or extra_query is not None:
        options["params"] = {**(query or {}), **(extra_query or {})}
    if not isinstance(timeout, NotGiven):
        options["timeout"] = timeout
    if idempotency_key is not None:
        options["idempotency_key"] = idempotency_key
    if is_given(post_parser):
        # Internal: list calls use it to attach the client to the page they return.
        options["post_parser"] = post_parser  # type: ignore
    # @stainlex-slot requestSecurityOption
    if security is not None:
        options["security"] = security
    # @stainlex-slot-end
    return options


class ForceMultipartDict(Dict[str, None]):
    """An empty mapping that is always true, so httpx sends multipart even without files."""

    def __bool__(self) -> bool:
        return True


class OtherPlatform:
    def __init__(self, name: str) -> None:
        self.name = name

    @override
    def __str__(self) -> str:
        return f"Other:{self.name}"


Platform = Union[
    OtherPlatform,
    Literal[
        "MacOS",
        "Linux",
        "Windows",
        "FreeBSD",
        "OpenBSD",
        "iOS",
        "Android",
        "Unknown",
    ],
]


def get_platform() -> Platform:
    """The operating system, as `X-Stainless-OS` reports it."""
    try:
        system = platform.system().lower()
        platform_name = platform.platform().lower()
    except Exception:
        return "Unknown"

    # Apple's mobile systems report Darwin, so the device name in the platform string tells them apart.
    if "iphone" in platform_name or "ipad" in platform_name:
        return "iOS"
    if system == "darwin":
        return "MacOS"
    if system == "windows":
        return "Windows"
    # Android reports Linux; its platform string names it.
    if "android" in platform_name:
        return "Android"
    if system == "linux":
        return _linux_family()
    return OtherPlatform(platform_name) if platform_name else "Unknown"


def _linux_family() -> Platform:
    """A Linux-like system: the BSDs by their distribution id, anything else as Linux."""
    bsd_names: Dict[str, Platform] = {"freebsd": "FreeBSD", "openbsd": "OpenBSD"}
    return bsd_names.get(distro.id(), "Linux")


@lru_cache(maxsize=None)
def platform_headers(version: str, *, platform: Platform | None) -> Dict[str, str]:
    return {
        "X-Stainless-Lang": "python",
        "X-Stainless-Package-Version": version,
        "X-Stainless-OS": str(platform or get_platform()),
        "X-Stainless-Arch": str(get_architecture()),
        "X-Stainless-Runtime": get_python_runtime(),
        "X-Stainless-Runtime-Version": get_python_version(),
    }


class OtherArch:
    def __init__(self, name: str) -> None:
        self.name = name

    @override
    def __str__(self) -> str:
        return f"other:{self.name}"


Arch = Union[OtherArch, Literal["x32", "x64", "arm", "arm64", "unknown"]]


def get_python_runtime() -> str:
    return _read_platform(platform.python_implementation)


def get_python_version() -> str:
    return _read_platform(platform.python_version)


def _read_platform(read: Callable[[], str]) -> str:
    try:
        return read()
    except Exception:
        return "unknown"


def get_architecture() -> Arch:
    """The CPU architecture, as `X-Stainless-Arch` reports it."""
    try:
        machine = platform.machine().lower()
    except Exception:
        return "unknown"

    known = _KNOWN_MACHINES.get(machine)
    if known is not None:
        return cast(Arch, known)
    if sys.maxsize <= 2**32:
        return "x32"
    return OtherArch(machine) if machine else "unknown"


def _merge_mappings(
    obj1: Mapping[_T_co, Union[_T, Omit]],
    obj2: Mapping[_T_co, Union[_T, Omit]],
) -> Dict[_T_co, _T]:
    """Both mappings in one, the second winning on a shared key, with every `Omit` value dropped."""
    merged = {**obj1, **obj2}
    return {key: value for key, value in merged.items() if not isinstance(value, Omit)}

