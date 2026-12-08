from __future__ import annotations

import os
import logging
from typing import TYPE_CHECKING, Iterator, AsyncIterator

import httpx
import pytest
from pytest_asyncio import is_async_test

from _stainlex_pkg import __CLIENT__, Async__CLIENT__, DefaultAioHttpClient
from _stainlex_pkg._utils import is_dict

if TYPE_CHECKING:
    from _pytest.fixtures import FixtureRequest  # pyright: ignore[reportPrivateImportUsage]

pytest.register_assert_rewrite("tests.utils")

logging.getLogger("_stainlex_pkg").setLevel(logging.DEBUG)


# Every async test runs in the session's event loop, so the session-scoped clients can be shared.
def pytest_collection_modifyitems(items: list[pytest.Function]) -> None:
    for item in items:
        if is_async_test(item):
            item.add_marker(pytest.mark.asyncio(loop_scope="session"), append=False)

    # respx mocks the httpx transport, which the aiohttp client does not use.
    for item in items:
        if "async_client" not in item.fixturenames or "respx_mock" not in item.fixturenames:
            continue
        if not hasattr(item, "callspec"):
            continue
        param = item.callspec.params.get("async_client")
        if is_dict(param) and param.get("http_client") == "aiohttp":
            item.add_marker(pytest.mark.skip(reason="aiohttp client is not compatible with respx_mock"))


base_url = os.environ.get("TEST_API_BASE_URL", "http://127.0.0.1:4010")

__TEST_OPTION_CONSTANTS__


@pytest.fixture(scope="session")
def client(request: FixtureRequest) -> Iterator[__CLIENT__]:
    strict = getattr(request, "param", True)
    if not isinstance(strict, bool):
        raise TypeError(f"Unexpected fixture parameter type {type(strict)}, expected {bool}")

    with __CLIENT__(base_url=base_url, __TEST_OPTION_ARGUMENTS___strict_response_validation=strict) as client:
        yield client


@pytest.fixture(scope="session")
async def async_client(request: FixtureRequest) -> AsyncIterator[Async__CLIENT__]:
    param = getattr(request, "param", True)
    strict = True
    http_client: None | httpx.AsyncClient = None
    if isinstance(param, bool):
        strict = param
    elif is_dict(param):
        strict = param.get("strict", True)
        assert isinstance(strict, bool)
        if param.get("http_client", "httpx") == "aiohttp":
            http_client = DefaultAioHttpClient()
    else:
        raise TypeError(f"Unexpected fixture parameter type {type(param)}, expected bool or dict")

    async with Async__CLIENT__(
        base_url=base_url, __TEST_OPTION_ARGUMENTS___strict_response_validation=strict, http_client=http_client
    ) as client:
        yield client
