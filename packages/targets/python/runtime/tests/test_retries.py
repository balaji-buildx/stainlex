from __future__ import annotations

import time
import random
import logging
import email.utils
from typing import Any, Dict, List, Callable

import httpx
import pytest

from _stainlex_pkg._models import FinalRequestOptions
from _stainlex_pkg._exceptions import APIStatusError, APITimeoutError, APIConnectionError
from _stainlex_pkg._base_client import SyncAPIClient, AsyncAPIClient

BASE_URL = "http://localhost:4010"

Handler = Callable[[httpx.Request], httpx.Response]


class _SyncClient(SyncAPIClient):
    def _make_status_error(self, err_msg: str, *, body: object, response: httpx.Response) -> APIStatusError:
        return APIStatusError(err_msg, response=response, body=body)


class _AsyncClient(AsyncAPIClient):
    def _make_status_error(self, err_msg: str, *, body: object, response: httpx.Response) -> APIStatusError:
        return APIStatusError(err_msg, response=response, body=body)


def _counting(handler: Handler, seen: List[httpx.Request]) -> Handler:
    def record(request: httpx.Request) -> httpx.Response:
        seen.append(request)
        return handler(request)

    return record


def _sync_client(handler: Handler, *, max_retries: int = 2) -> _SyncClient:
    client = _SyncClient(
        version="1.2.3",
        base_url=BASE_URL,
        max_retries=max_retries,
        http_client=httpx.Client(transport=httpx.MockTransport(handler)),
        _strict_response_validation=False,
    )
    # No real waiting in tests: the delay itself is tested on `_calculate_retry_timeout`.
    client._calculate_retry_timeout = lambda *_args, **_kwargs: 0  # type: ignore[method-assign]
    return client


def _async_client(handler: Handler, *, max_retries: int = 2) -> _AsyncClient:
    client = _AsyncClient(
        version="1.2.3",
        base_url=BASE_URL,
        max_retries=max_retries,
        http_client=httpx.AsyncClient(transport=httpx.MockTransport(handler)),
        _strict_response_validation=False,
    )
    client._calculate_retry_timeout = lambda *_args, **_kwargs: 0  # type: ignore[method-assign]
    return client


def _status(code: int, headers: Dict[str, str] | None = None) -> Handler:
    return lambda _request: httpx.Response(code, json={"code": code}, headers=headers)


def _options() -> FinalRequestOptions:
    return FinalRequestOptions.construct(method="get", url="/cards")


# One client for every delay check: `_calculate_retry_timeout` reads only its `max_retries`.
_DELAY_CLIENT = _SyncClient(
    version="1.2.3",
    base_url=BASE_URL,
    max_retries=10,
    http_client=httpx.Client(transport=httpx.MockTransport(_status(200))),
    _strict_response_validation=False,
)


def _delay(retries_taken: int, headers: Dict[str, str] | None = None) -> float:
    response_headers = None if headers is None else httpx.Headers(headers)
    return _DELAY_CLIENT._calculate_retry_timeout(10 - retries_taken, _options(), response_headers)


@pytest.mark.parametrize("retries_taken", [0, 1, 2, 3])
def test_backoff_delay_stays_in_the_jitter_band(retries_taken: int) -> None:
    ceiling = min(0.5 * 2**retries_taken, 8.0)
    for seed in range(50):
        random.seed(seed)
        delay = _delay(retries_taken)
        assert 0.75 * ceiling <= delay <= ceiling


def test_backoff_delay_is_repeatable_under_a_seed() -> None:
    random.seed(406)
    first = [_delay(n) for n in range(4)]
    random.seed(406)
    assert [_delay(n) for n in range(4)] == first


def test_backoff_delay_is_capped_at_eight_seconds() -> None:
    random.seed(1)
    assert 6.0 <= _delay(9) <= 8.0


def test_a_retry_after_above_sixty_seconds_falls_back_to_backoff() -> None:
    random.seed(2)
    assert 0.375 <= _delay(0, {"retry-after": "61"}) <= 0.5


def test_a_retry_after_of_sixty_seconds_is_used_as_given() -> None:
    assert _delay(0, {"retry-after": "60"}) == 60.0


def test_a_retry_after_of_zero_falls_back_to_backoff() -> None:
    random.seed(3)
    assert 0.375 <= _delay(0, {"retry-after": "0"}) <= 0.5


def test_retry_after_ms_is_read_before_retry_after() -> None:
    assert _delay(0, {"retry-after-ms": "1500", "retry-after": "30"}) == 1.5


def test_an_unreadable_retry_after_ms_falls_through_to_retry_after() -> None:
    assert _delay(0, {"retry-after-ms": "soon", "retry-after": "2.5"}) == 2.5


def test_retry_after_may_be_an_http_date() -> None:
    in_ten_seconds = email.utils.formatdate(time.time() + 10)
    assert 8.0 <= _delay(0, {"retry-after": in_ten_seconds}) <= 10.0


def test_two_retries_make_three_attempts() -> None:
    seen: List[httpx.Request] = []
    client = _sync_client(_counting(_status(500), seen))

    with pytest.raises(APIStatusError) as raised:
        client.get("/cards", cast_to=object)

    assert len(seen) == 3
    assert raised.value.status_code == 500


async def test_two_retries_make_three_attempts_on_the_async_client() -> None:
    seen: List[httpx.Request] = []
    client = _async_client(_counting(_status(500), seen))

    with pytest.raises(APIStatusError):
        await client.get("/cards", cast_to=object)

    assert len(seen) == 3


@pytest.mark.parametrize("code", [408, 409, 429, 500, 503])
def test_retryable_statuses_are_retried(code: int) -> None:
    seen: List[httpx.Request] = []
    with pytest.raises(APIStatusError):
        _sync_client(_counting(_status(code), seen)).get("/cards", cast_to=object)
    assert len(seen) == 3


@pytest.mark.parametrize("code", [400, 401, 404, 422])
def test_other_statuses_are_not_retried(code: int) -> None:
    seen: List[httpx.Request] = []
    with pytest.raises(APIStatusError):
        _sync_client(_counting(_status(code), seen)).get("/cards", cast_to=object)
    assert len(seen) == 1


def test_x_should_retry_false_stops_a_retryable_status() -> None:
    seen: List[httpx.Request] = []
    with pytest.raises(APIStatusError):
        _sync_client(_counting(_status(500, {"x-should-retry": "false"}), seen)).get("/cards", cast_to=object)
    assert len(seen) == 1


def test_x_should_retry_true_retries_any_status() -> None:
    seen: List[httpx.Request] = []
    with pytest.raises(APIStatusError):
        _sync_client(_counting(_status(400, {"x-should-retry": "true"}), seen)).get("/cards", cast_to=object)
    assert len(seen) == 3


def test_a_success_after_a_failure_returns_the_body() -> None:
    replies = iter([httpx.Response(503), httpx.Response(200, json={"id": "card_1"})])
    client = _sync_client(lambda _request: next(replies))

    assert client.get("/cards", cast_to=object) == {"id": "card_1"}


def test_a_timeout_is_retried_then_raised_as_a_timeout_error() -> None:
    seen: List[httpx.Request] = []

    def time_out(request: httpx.Request) -> httpx.Response:
        raise httpx.ReadTimeout("slow", request=request)

    with pytest.raises(APITimeoutError):
        _sync_client(_counting(time_out, seen)).get("/cards", cast_to=object)
    assert len(seen) == 3


def test_any_transport_failure_is_retried_then_raised_as_a_connection_error() -> None:
    seen: List[httpx.Request] = []

    def fail(_request: httpx.Request) -> httpx.Response:
        raise RuntimeError("socket closed")

    with pytest.raises(APIConnectionError) as raised:
        _sync_client(_counting(fail, seen)).get("/cards", cast_to=object)
    assert len(seen) == 3
    assert not isinstance(raised.value, APITimeoutError)


async def test_the_async_client_retries_a_timeout() -> None:
    seen: List[httpx.Request] = []

    def time_out(request: httpx.Request) -> httpx.Response:
        raise httpx.ConnectTimeout("slow", request=request)

    with pytest.raises(APITimeoutError):
        await _async_client(_counting(time_out, seen)).get("/cards", cast_to=object)
    assert len(seen) == 3


def test_a_per_request_max_retries_overrides_the_client() -> None:
    seen: List[httpx.Request] = []
    client = _sync_client(_counting(_status(500), seen))

    with pytest.raises(APIStatusError):
        client.get("/cards", cast_to=object, options={"max_retries": 0})
    assert len(seen) == 1


def test_max_retries_none_is_refused() -> None:
    none: Any = None
    with pytest.raises(TypeError, match="max_retries cannot be None"):
        _SyncClient(version="1", base_url=BASE_URL, max_retries=none, _strict_response_validation=False)


LOGGER = "_stainlex_pkg._base_client"


def _time_out(request: httpx.Request) -> httpx.Response:
    raise httpx.ReadTimeout("slow", request=request)


def _fail(_request: httpx.Request) -> httpx.Response:
    raise RuntimeError("socket closed")


def _records(caplog: pytest.LogCaptureFixture, message: str) -> List[logging.LogRecord]:
    return [record for record in caplog.records if record.getMessage() == message]


def _assert_attempt_logs(caplog: pytest.LogCaptureFixture) -> None:
    timeouts = _records(caplog, "Encountered httpx.TimeoutException")
    failures = _records(caplog, "Encountered Exception")
    statuses = _records(caplog, "Encountered httpx.HTTPStatusError")
    assert len(timeouts) == 3 and len(failures) == 3 and len(statuses) == 3
    assert all(record.exc_info and record.exc_info[0] is httpx.ReadTimeout for record in timeouts)
    assert all(record.exc_info and record.exc_info[0] is RuntimeError for record in failures)
    assert all(record.exc_info and record.exc_info[0] is httpx.HTTPStatusError for record in statuses)


def test_each_failed_attempt_is_logged_as_the_reference_logs_it(caplog: pytest.LogCaptureFixture) -> None:
    caplog.set_level(logging.DEBUG, logger=LOGGER)
    for handler in (_time_out, _fail, _status(500)):
        with pytest.raises((APIConnectionError, APIStatusError)):
            _sync_client(handler).get("/cards", cast_to=object)

    _assert_attempt_logs(caplog)


async def test_each_failed_attempt_is_logged_as_the_reference_logs_it_on_the_async_client(
    caplog: pytest.LogCaptureFixture,
) -> None:
    caplog.set_level(logging.DEBUG, logger=LOGGER)
    for handler in (_time_out, _fail, _status(500)):
        with pytest.raises((APIConnectionError, APIStatusError)):
            await _async_client(handler).get("/cards", cast_to=object)

    _assert_attempt_logs(caplog)
