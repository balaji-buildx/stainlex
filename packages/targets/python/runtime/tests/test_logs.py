"""Logging: `STAINLEX_ENV_PREFIX_LOG` picks the level, and no credential reaches a log line.

A credential is redacted as `***` wherever the client logs it: a call's headers in the request options,
a query key in a logged URL (this client's and httpx's own line), and the cookies a response sets. The
names are the ones the SDK registers, besides the always-sensitive `Authorization` and cookie headers.
"""

from __future__ import annotations

import logging
from typing import Dict, Iterator

import httpx
import pytest

from _stainlex_pkg._utils import _logs
from _stainlex_pkg._exceptions import APIStatusError
from _stainlex_pkg._base_client import SyncAPIClient, make_request_options

BASE_URL = "http://localhost:4010"
LOGGER = "_stainlex_pkg._base_client"


class _Client(SyncAPIClient):
    @property
    def default_query(self) -> Dict[str, object]:
        return {**super().default_query, "api_key": "secret_q"}

    def _make_status_error(self, err_msg: str, *, body: object, response: httpx.Response) -> APIStatusError:
        return APIStatusError(err_msg, response=response, body=body)


@pytest.fixture(autouse=True)
def _registered_names() -> Iterator[None]:
    names = (set(_logs.REDACTED_HEADER_NAMES), set(_logs.REDACTED_QUERY_NAMES))
    _logs.register_credential_names(headers=["X-Api-Key"], queries=["api_key"])
    _logs.setup_logging()
    yield
    _logs.REDACTED_HEADER_NAMES.clear()
    _logs.REDACTED_HEADER_NAMES.update(names[0])
    _logs.REDACTED_QUERY_NAMES.clear()
    _logs.REDACTED_QUERY_NAMES.update(names[1])


def _call(caplog: pytest.LogCaptureFixture, **headers: str) -> None:
    caplog.set_level(logging.DEBUG)
    client = _Client(
        version="1",
        base_url=BASE_URL,
        http_client=httpx.Client(
            transport=httpx.MockTransport(lambda _: httpx.Response(200, json={}, headers={"Set-Cookie": "session=cookie_v"}))
        ),
        _strict_response_validation=False,
    )
    client.get("/cards", cast_to=object, options=make_request_options(extra_headers=headers))


def test_a_call_header_that_carries_a_credential_is_logged_as_stars(caplog: pytest.LogCaptureFixture) -> None:
    _call(caplog, Authorization="Bearer secret_h", **{"X-Api-Key": "secret_k", "X-Other": "visible"})

    options = next(record.getMessage() for record in caplog.records if record.getMessage().startswith("Request options"))
    assert "'Authorization': '***'" in options and "'X-Api-Key': '***'" in options
    assert "'X-Other': 'visible'" in options
    assert "secret_h" not in caplog.text and "secret_k" not in caplog.text


def test_a_query_key_is_logged_as_stars_in_the_clients_line_and_in_httpxs(caplog: pytest.LogCaptureFixture) -> None:
    _call(caplog)

    sending = next(record.getMessage() for record in caplog.records if record.getMessage().startswith("Sending HTTP Request"))
    assert sending == f"Sending HTTP Request: GET {BASE_URL}/cards?api_key=***"
    httpx_line = next(record.getMessage() for record in caplog.records if record.name == "httpx")
    assert "api_key=***" in httpx_line
    assert "secret_q" not in caplog.text


def test_the_cookies_a_response_sets_are_logged_as_stars(caplog: pytest.LogCaptureFixture) -> None:
    _call(caplog)

    response_line = next(record.getMessage() for record in caplog.records if record.getMessage().startswith("HTTP Response"))
    assert "'set-cookie': '***'" in response_line.lower() and "cookie_v" not in caplog.text


@pytest.mark.parametrize(("value", "level"), [("debug", logging.DEBUG), ("info", logging.INFO)])
def test_the_log_variable_turns_on_the_package_and_httpx_loggers(
    monkeypatch: pytest.MonkeyPatch, value: str, level: int
) -> None:
    monkeypatch.setenv("STAINLEX_ENV_PREFIX_LOG", value)
    before = (_logs.logger.level, _logs.httpx_logger.level)
    try:
        _logs.setup_logging()
        assert (_logs.logger.level, _logs.httpx_logger.level) == (level, level)
    finally:
        _logs.logger.setLevel(before[0])
        _logs.httpx_logger.setLevel(before[1])


def test_any_other_value_leaves_the_loggers_alone(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("STAINLEX_ENV_PREFIX_LOG", "warn")
    before = (_logs.logger.level, _logs.httpx_logger.level)

    _logs.setup_logging()

    assert (_logs.logger.level, _logs.httpx_logger.level) == before
