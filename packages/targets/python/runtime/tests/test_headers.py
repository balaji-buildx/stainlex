from __future__ import annotations

import platform
from typing import Any, Dict, List, Iterator, Optional

import httpx
import pytest

from _stainlex_pkg import _base_client
from _stainlex_pkg._types import omit
from _stainlex_pkg._exceptions import APIStatusError
from _stainlex_pkg._base_client import SyncAPIClient, AsyncAPIClient, make_request_options

BASE_URL = "http://localhost:4010"


class Acme(SyncAPIClient):
    def _make_status_error(self, err_msg: str, *, body: object, response: httpx.Response) -> APIStatusError:
        return APIStatusError(err_msg, response=response, body=body)


class AsyncAcme(AsyncAPIClient):
    def _make_status_error(self, err_msg: str, *, body: object, response: httpx.Response) -> APIStatusError:
        return APIStatusError(err_msg, response=response, body=body)


@pytest.fixture(autouse=True)
def _fresh_platform_headers() -> Iterator[None]:
    # The platform headers are cached per version; a test that patches `platform` needs a fresh read.
    _base_client.platform_headers.cache_clear()
    yield
    _base_client.platform_headers.cache_clear()


def _client(
    seen: List[httpx.Request], *, status: int = 200, max_retries: int = 2, timeout: Any = None, **kwargs: Any
) -> Acme:
    def reply(request: httpx.Request) -> httpx.Response:
        seen.append(request)
        return httpx.Response(status, json={})

    client = Acme(
        version="1.2.3",
        base_url=BASE_URL,
        max_retries=max_retries,
        timeout=timeout,
        http_client=httpx.Client(transport=httpx.MockTransport(reply)),
        _strict_response_validation=False,
        **kwargs,
    )
    client._calculate_retry_timeout = lambda *_args, **_kwargs: 0  # type: ignore[method-assign]
    return client


def _send(client: Acme, *, method: str = "get", headers: Optional[Dict[str, Any]] = None, **kwargs: Any) -> None:
    options = make_request_options(extra_headers=headers, **kwargs)
    try:
        if method == "get":
            client.get("/cards", cast_to=object, options=options)
        else:
            client.post("/cards", cast_to=object, body={"name": "x"}, options=options)
    except APIStatusError:
        pass


def test_the_six_platform_headers(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(platform, "system", lambda: "Linux")
    monkeypatch.setattr(platform, "platform", lambda: "Linux-6.1-x86_64")
    monkeypatch.setattr(platform, "machine", lambda: "x86_64")
    monkeypatch.setattr(_base_client.distro, "id", lambda: "ubuntu")
    seen: List[httpx.Request] = []
    _send(_client(seen))

    headers = seen[0].headers
    assert headers["X-Stainless-Lang"] == "python"
    assert headers["X-Stainless-Package-Version"] == "1.2.3"
    assert headers["X-Stainless-OS"] == "Linux"
    assert headers["X-Stainless-Arch"] == "x64"
    assert headers["X-Stainless-Runtime"] == platform.python_implementation()
    assert headers["X-Stainless-Runtime-Version"] == platform.python_version()


@pytest.mark.parametrize(
    "machine, arch",
    [("x86_64", "x64"), ("aarch64", "arm64"), ("arm64", "arm64"), ("arm", "arm"), ("riscv64", "other:riscv64")],
)
def test_the_architecture_header(monkeypatch: pytest.MonkeyPatch, machine: str, arch: str) -> None:
    monkeypatch.setattr(platform, "machine", lambda: machine)
    assert str(_base_client.get_architecture()) == arch


@pytest.mark.parametrize(
    "system, name, distro_id, os_name",
    [
        ("Darwin", "Darwin-21.6.0-iPhone12,1-64bit", "", "iOS"),
        ("Darwin", "macOS-14.0-arm64", "", "MacOS"),
        ("Windows", "Windows-11", "", "Windows"),
        ("Linux", "Linux-5.10-android12-aarch64", "", "Android"),
        ("Linux", "Linux-6.1-x86_64", "freebsd", "FreeBSD"),
        ("Linux", "Linux-6.1-x86_64", "openbsd", "OpenBSD"),
        ("Linux", "Linux-6.1-x86_64", "debian", "Linux"),
        ("Plan9", "Plan9-4", "", "Other:plan9-4"),
    ],
)
def test_the_os_header(
    monkeypatch: pytest.MonkeyPatch, system: str, name: str, distro_id: str, os_name: str
) -> None:
    monkeypatch.setattr(platform, "system", lambda: system)
    monkeypatch.setattr(platform, "platform", lambda: name)
    monkeypatch.setattr(_base_client.distro, "id", lambda: distro_id)
    assert str(_base_client.get_platform()) == os_name


def test_the_user_agent_names_the_client_class_and_version() -> None:
    seen: List[httpx.Request] = []
    _send(_client(seen))

    assert seen[0].headers["User-Agent"] == "Acme/Python 1.2.3"


def test_json_is_accepted_and_sent() -> None:
    seen: List[httpx.Request] = []
    client = _client(seen)
    _send(client)
    _send(client, method="post")

    assert seen[0].headers["Accept"] == "application/json"
    assert "Content-Type" not in seen[0].headers
    assert seen[1].headers["Content-Type"] == "application/json"
    assert seen[1].content == b'{"name":"x"}'


def test_the_retry_count_header_counts_each_attempt() -> None:
    seen: List[httpx.Request] = []
    _send(_client(seen, status=500))

    assert [request.headers["x-stainless-retry-count"] for request in seen] == ["0", "1", "2"]


def test_a_caller_retry_count_header_is_kept_and_omit_removes_it() -> None:
    seen: List[httpx.Request] = []
    client = _client(seen)
    _send(client, headers={"X-Stainless-Retry-Count": "42"})
    _send(client, headers={"x-stainless-retry-count": omit})

    assert seen[0].headers["x-stainless-retry-count"] == "42"
    assert "x-stainless-retry-count" not in seen[1].headers


def test_default_headers_do_not_suppress_the_retry_count() -> None:
    seen: List[httpx.Request] = []
    _send(_client(seen, custom_headers={"x-stainless-retry-count": "9"}))

    assert seen[0].headers["x-stainless-retry-count"] == "0"


@pytest.mark.parametrize(
    "timeout, header",
    [(httpx.Timeout(10.0, read=7.0), "7.0"), (12.5, "12.5"), (None, None)],
)
def test_the_read_timeout_header(timeout: Any, header: Optional[str]) -> None:
    seen: List[httpx.Request] = []
    _send(_client(seen, timeout=timeout))

    assert seen[0].headers.get("x-stainless-read-timeout") == header


def test_a_per_request_timeout_sets_the_read_timeout_header() -> None:
    seen: List[httpx.Request] = []
    _send(_client(seen, timeout=30.0), timeout=4.0)

    assert seen[0].headers["x-stainless-read-timeout"] == "4.0"


def test_no_x_stainless_timeout_header_is_sent() -> None:
    seen: List[httpx.Request] = []
    _send(_client(seen, timeout=30.0))

    assert "x-stainless-timeout" not in seen[0].headers


def test_no_idempotency_header_is_sent_by_default() -> None:
    seen: List[httpx.Request] = []
    client = _client(seen, status=500)
    _send(client, method="post")

    assert client._idempotency_header is None
    assert all("stainless-python-retry" not in str(request.headers) for request in seen)


def test_one_idempotency_key_is_reused_across_retries_of_a_non_get_call() -> None:
    seen: List[httpx.Request] = []
    client = _client(seen, status=500)
    client._idempotency_header = "Idempotency-Key"
    _send(client, method="post")
    _send(client, method="post")

    keys = [request.headers["Idempotency-Key"] for request in seen]
    assert len(keys) == 6
    assert len(set(keys[:3])) == 1 and len(set(keys[3:])) == 1
    assert keys[0] != keys[3]
    assert keys[0].startswith("stainless-python-retry-")


def test_a_get_call_gets_no_idempotency_key() -> None:
    seen: List[httpx.Request] = []
    client = _client(seen)
    client._idempotency_header = "Idempotency-Key"
    _send(client)

    assert "Idempotency-Key" not in seen[0].headers


def test_a_caller_idempotency_key_is_sent_as_given() -> None:
    seen: List[httpx.Request] = []
    client = _client(seen)
    client._idempotency_header = "Idempotency-Key"
    _send(client, method="post", idempotency_key="mine")

    assert seen[0].headers["Idempotency-Key"] == "mine"


async def test_the_async_client_sends_the_same_headers() -> None:
    seen: List[httpx.Request] = []

    def reply(request: httpx.Request) -> httpx.Response:
        seen.append(request)
        return httpx.Response(200, json={})

    client = AsyncAcme(
        version="1.2.3",
        base_url=BASE_URL,
        http_client=httpx.AsyncClient(transport=httpx.MockTransport(reply)),
        _strict_response_validation=False,
    )
    await client.get("/cards", cast_to=object)

    headers = seen[0].headers
    assert headers["User-Agent"] == "AsyncAcme/Python 1.2.3"
    assert headers["X-Stainless-Lang"] == "python"
    assert headers["x-stainless-retry-count"] == "0"


def test_raw_bytes_as_body_warn_at_the_caller() -> None:
    seen: List[httpx.Request] = []
    client = _client(seen)

    with pytest.warns(DeprecationWarning) as record:
        client.post("/cards", cast_to=object, body=b"raw")
        client.delete("/cards", cast_to=object, body=b"raw")

    assert [warning.filename for warning in record] == [__file__, __file__]
