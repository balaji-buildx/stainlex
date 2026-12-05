from __future__ import annotations

import os
import json
from typing import Any, Union

import httpx
import pytest
from respx import MockRouter

from _stainlex_pkg import __CLIENT__, Async__CLIENT__, APIStatusError, APIResponseValidationError
from _stainlex_pkg._types import Omit
from _stainlex_pkg._models import BaseModel, FinalRequestOptions
from _stainlex_pkg._constants import DEFAULT_TIMEOUT

from .utils import update_env

base_url = os.environ.get("TEST_API_BASE_URL", "http://127.0.0.1:4010")

__TEST_OPTION_CONSTANTS__


class Model(BaseModel):
    foo: str


class OtherModel(BaseModel):
    bar: int


def make_client(**kwargs: Any) -> __CLIENT__:
    """A client of the test options pointed at `base_url`, with whatever else the test passes."""
    kwargs.setdefault("base_url", base_url)
    kwargs.setdefault("_strict_response_validation", True)
    return __CLIENT__(__TEST_OPTION_ARGUMENTS__**kwargs)


def make_async_client(**kwargs: Any) -> Async__CLIENT__:
    """The async twin of `make_client`."""
    kwargs.setdefault("base_url", base_url)
    kwargs.setdefault("_strict_response_validation", True)
    return Async__CLIENT__(__TEST_OPTION_ARGUMENTS__**kwargs)


def build_request(client: __CLIENT__ | Async__CLIENT__, **options: Any) -> httpx.Request:
    """The request the client would send for `options`, without sending it."""
    options.setdefault("method", "get")
    options.setdefault("url", "/foo")
    return client._build_request(FinalRequestOptions.construct(**options))


def mirror_request_content(request: httpx.Request) -> httpx.Response:
    return httpx.Response(200, content=request.content)


def zero_retry_timeout(*_args: Any, **_kwargs: Any) -> float:
    return 0.0


class Test__CLIENT__:
    @pytest.mark.respx(base_url=base_url)
    def test_raw_response(self, respx_mock: MockRouter, client: __CLIENT__) -> None:
        respx_mock.post("/foo").mock(return_value=httpx.Response(200, json={"foo": "bar"}))

        response = client.post("/foo", cast_to=httpx.Response)
        assert response.status_code == 200
        assert isinstance(response, httpx.Response)
        assert response.json() == {"foo": "bar"}

    def test_copy(self, client: __CLIENT__) -> None:
        assert client.copy(max_retries=7).max_retries == 7
        assert client.with_options(max_retries=7).max_retries == 7
        assert client.max_retries != 7

    def test_copy_default_headers(self) -> None:
        client = make_client(default_headers={"X-Foo": "bar"})
        assert client.copy().default_headers["X-Foo"] == "bar"
        assert client.copy(default_headers={"X-Bar": "baz"}).default_headers["X-Foo"] == "bar"
        assert "X-Foo" not in client.copy(set_default_headers={"X-Bar": "baz"}).default_headers
        with pytest.raises(ValueError):
            client.copy(default_headers={}, set_default_headers={})

    def test_copy_default_query(self) -> None:
        client = make_client(default_query={"foo": "bar"})
        assert dict(build_request(client.copy()).url.params) == {"foo": "bar"}
        assert dict(build_request(client.copy(set_default_query={"bar": "baz"})).url.params) == {"bar": "baz"}
        with pytest.raises(ValueError):
            client.copy(default_query={}, set_default_query={})

    def test_request_timeout(self, client: __CLIENT__) -> None:
        assert build_request(client).extensions["timeout"] == DEFAULT_TIMEOUT.as_dict()
        request = build_request(client, timeout=httpx.Timeout(100.0))
        assert request.extensions["timeout"] == httpx.Timeout(100.0).as_dict()

    def test_client_timeout_option(self) -> None:
        client = make_client(timeout=httpx.Timeout(0))
        assert build_request(client).extensions["timeout"] == httpx.Timeout(0).as_dict()

    def test_default_headers_option(self) -> None:
        request = build_request(make_client(default_headers={"X-Foo": "bar"}))
        assert request.headers.get("x-foo") == "bar"
        assert request.headers.get("x-stainless-lang") == "python"

    def test_default_query_option(self) -> None:
        client = make_client(default_query={"query_param": "bar"})
        assert dict(build_request(client).url.params) == {"query_param": "bar"}
        assert dict(build_request(client, params={"foo": "baz"}).url.params) == {"query_param": "bar", "foo": "baz"}

    def test_request_extra_json(self, client: __CLIENT__) -> None:
        request = build_request(client, method="post", json_data={"foo": "bar"}, extra_json={"baz": False})
        assert json.loads(request.content.decode("utf-8")) == {"foo": "bar", "baz": False}

    def test_request_extra_headers(self, client: __CLIENT__) -> None:
        assert build_request(client, headers={"X-Foo": "Foo"}).headers.get("X-Foo") == "Foo"

    def test_request_extra_query(self, client: __CLIENT__) -> None:
        assert dict(build_request(client, params={"foo": "2"}).url.params) == {"foo": "2"}

    def test_multipart_repeating_array(self, client: __CLIENT__) -> None:
        boundary = "6b7ba517d0c1"
        request = build_request(
            client,
            method="post",
            headers={"Content-Type": f"multipart/form-data; boundary={boundary}"},
            json_data={"array": ["foo", "bar"]},
            files=[("foo.txt", b"hello world")],
        )
        parts = request.read().split(f"--{boundary}".encode())
        separator = b"\r\n\r\n"
        values = [part.split(separator, 1)[1].rstrip(b"\r\n") for part in parts if separator in part]
        # Each list item is its own part, and the file follows them.
        assert values[-1] == b"hello world"
        assert b"".join(values[:-1]).replace(b",", b"") == b"foobar"
        assert b'name="foo.txt"' in parts[-2]

    @pytest.mark.respx(base_url=base_url)
    def test_binary_content_upload(self, respx_mock: MockRouter, client: __CLIENT__) -> None:
        respx_mock.post("/upload").mock(side_effect=mirror_request_content)

        sent = b"raw bytes sent as they are"
        response = client.post(
            "/upload",
            content=sent,
            cast_to=httpx.Response,
            options={"headers": {"Content-Type": "application/octet-stream"}},
        )
        assert response.request.headers["Content-Type"] == "application/octet-stream"
        assert response.content == sent

    @pytest.mark.parametrize("given", ["http://localhost:5000/custom/path/", "http://localhost:5000/custom/path"])
    def test_base_url_trailing_slash(self, given: str) -> None:
        assert build_request(make_client(base_url=given)).url == "http://localhost:5000/custom/path/foo"

    def test_absolute_request_url(self, client: __CLIENT__) -> None:
        assert build_request(client, url="https://myapi.com/foo").url == "https://myapi.com/foo"

    def test_base_url_setter(self) -> None:
        client = make_client(base_url="https://example.com/from_init")
        client.base_url = "https://example.com/from_setter"
        assert client.base_url == "https://example.com/from_setter/"

    def test_base_url_env(self) -> None:
        with update_env(STAINLEX_ENV_PREFIX_BASE_URL="http://localhost:5000/from/env"):
            assert __CLIENT__(__TEST_OPTION_ARGUMENTS__).base_url == "http://localhost:5000/from/env/"

    def test_client_context_manager(self) -> None:
        client = make_client()
        with client as entered:
            assert entered is client
            assert not client.is_closed()
        assert client.is_closed()

    def test_copied_client_does_not_close_http(self) -> None:
        client = make_client()
        copied = client.copy()
        del copied
        assert not client.is_closed()

    @pytest.mark.respx(base_url=base_url)
    def test_client_response_validation_error(self, respx_mock: MockRouter, client: __CLIENT__) -> None:
        respx_mock.get("/foo").mock(return_value=httpx.Response(200, json={"foo": {"invalid": True}}))

        with pytest.raises(APIResponseValidationError):
            client.get("/foo", cast_to=Model)

    def test_client_max_retries_validation(self) -> None:
        with pytest.raises(TypeError):
            make_client(max_retries=None)

    @pytest.mark.respx(base_url=base_url)
    def test_received_text_for_expected_json(self, respx_mock: MockRouter) -> None:
        respx_mock.get("/foo").mock(return_value=httpx.Response(200, text="my-custom-format"))

        with pytest.raises(APIResponseValidationError):
            make_client().get("/foo", cast_to=Model)
        assert make_client(_strict_response_validation=False).get("/foo", cast_to=Model) == "my-custom-format"  # type: ignore[comparison-overlap]

    @pytest.mark.respx(base_url=base_url)
    def test_union_response(self, respx_mock: MockRouter, client: __CLIENT__) -> None:
        respx_mock.get("/foo").mock(return_value=httpx.Response(200, json={"bar": 1}))

        response = client.get("/foo", cast_to=Union[Model, OtherModel])  # type: ignore[arg-type]
        assert isinstance(response, OtherModel)
        assert response.bar == 1

    @pytest.mark.parametrize(
        "remaining_retries,retry_after,timeout",
        [[3, "20", 20], [3, "60", 60], [3, "61", 0.5], [3, "-10", 0.5], [3, "", 0.5], [2, "", 1.0], [1, "", 2.0]],
    )
    def test_parse_retry_after_header(self, remaining_retries: int, retry_after: str, timeout: float) -> None:
        client = make_client(max_retries=3)
        options = FinalRequestOptions(method="get", url="/foo", max_retries=3)
        headers = httpx.Headers({"retry-after": retry_after})
        calculated = client._calculate_retry_timeout(remaining_retries, options, headers)
        assert calculated == pytest.approx(timeout, abs=timeout * 0.25)  # pyright: ignore[reportUnknownMemberType]

    @pytest.mark.respx(base_url=base_url)
    @pytest.mark.parametrize("failures_before_success", [0, 2, 4])
    def test_retries_taken(
        self, respx_mock: MockRouter, monkeypatch: pytest.MonkeyPatch, failures_before_success: int
    ) -> None:
        client = make_client(max_retries=4)
        monkeypatch.setattr(client, "_calculate_retry_timeout", zero_retry_timeout)
        attempts: list[httpx.Request] = []

        def respond(request: httpx.Request) -> httpx.Response:
            attempts.append(request)
            return httpx.Response(500 if len(attempts) <= failures_before_success else 200, json={"foo": "bar"})

        respx_mock.get("/foo").mock(side_effect=respond)
        assert client.get("/foo", cast_to=httpx.Response).status_code == 200
        counts = [int(request.headers["x-stainless-retry-count"]) for request in attempts]
        assert counts == list(range(failures_before_success + 1))

    @pytest.mark.respx(base_url=base_url)
    def test_omit_retry_count_header(self, respx_mock: MockRouter, client: __CLIENT__) -> None:
        route = respx_mock.get("/foo").mock(return_value=httpx.Response(200))

        client.get("/foo", cast_to=httpx.Response, options={"headers": {"x-stainless-retry-count": Omit()}})
        assert "x-stainless-retry-count" not in route.calls.last.request.headers

    @pytest.mark.respx(base_url=base_url)
    def test_overwrite_retry_count_header(self, respx_mock: MockRouter, client: __CLIENT__) -> None:
        route = respx_mock.get("/foo").mock(return_value=httpx.Response(200))

        client.get("/foo", cast_to=httpx.Response, options={"headers": {"x-stainless-retry-count": "42"}})
        assert route.calls.last.request.headers["x-stainless-retry-count"] == "42"

    def test_proxy_environment_variables(self, monkeypatch: pytest.MonkeyPatch) -> None:
        monkeypatch.setenv("HTTPS_PROXY", "https://example.org")

        mounts = tuple(make_client()._client._mounts.items())  # pyright: ignore[reportPrivateUsage]
        assert len(mounts) == 1
        assert mounts[0][0].pattern == "https://"

    @pytest.mark.respx(base_url=base_url)
    def test_follow_redirects(self, respx_mock: MockRouter, client: __CLIENT__) -> None:
        respx_mock.post("/redirect").mock(return_value=httpx.Response(302, headers={"Location": f"{base_url}/redirected"}))
        respx_mock.get("/redirected").mock(return_value=httpx.Response(200, json={"status": "ok"}))

        response = client.post("/redirect", cast_to=httpx.Response)
        assert response.json() == {"status": "ok"}

    @pytest.mark.respx(base_url=base_url)
    def test_follow_redirects_disabled(self, respx_mock: MockRouter, client: __CLIENT__) -> None:
        respx_mock.post("/redirect").mock(return_value=httpx.Response(302, headers={"Location": f"{base_url}/redirected"}))

        with pytest.raises(APIStatusError) as raised:
            client.post("/redirect", cast_to=httpx.Response, options={"follow_redirects": False})
        assert raised.value.response.status_code == 302


class TestAsync__CLIENT__:
    @pytest.mark.respx(base_url=base_url)
    async def test_raw_response(self, respx_mock: MockRouter, async_client: Async__CLIENT__) -> None:
        respx_mock.post("/foo").mock(return_value=httpx.Response(200, json={"foo": "bar"}))

        response = await async_client.post("/foo", cast_to=httpx.Response)
        assert response.status_code == 200
        assert response.json() == {"foo": "bar"}

    def test_copy(self, async_client: Async__CLIENT__) -> None:
        assert async_client.copy(max_retries=7).max_retries == 7
        assert async_client.max_retries != 7

    def test_request_timeout(self, async_client: Async__CLIENT__) -> None:
        assert build_request(async_client).extensions["timeout"] == DEFAULT_TIMEOUT.as_dict()

    async def test_client_context_manager(self) -> None:
        client = make_async_client()
        async with client as entered:
            assert entered is client
            assert not client.is_closed()
        assert client.is_closed()

    @pytest.mark.respx(base_url=base_url)
    async def test_client_response_validation_error(self, respx_mock: MockRouter) -> None:
        respx_mock.get("/foo").mock(return_value=httpx.Response(200, json={"foo": {"invalid": True}}))

        with pytest.raises(APIResponseValidationError):
            await make_async_client().get("/foo", cast_to=Model)

    @pytest.mark.respx(base_url=base_url)
    @pytest.mark.parametrize("failures_before_success", [0, 2, 4])
    async def test_retries_taken(
        self, respx_mock: MockRouter, monkeypatch: pytest.MonkeyPatch, failures_before_success: int
    ) -> None:
        client = make_async_client(max_retries=4)
        monkeypatch.setattr(client, "_calculate_retry_timeout", zero_retry_timeout)
        attempts: list[httpx.Request] = []

        def respond(request: httpx.Request) -> httpx.Response:
            attempts.append(request)
            return httpx.Response(500 if len(attempts) <= failures_before_success else 200, json={"foo": "bar"})

        respx_mock.get("/foo").mock(side_effect=respond)
        assert (await client.get("/foo", cast_to=httpx.Response)).status_code == 200
        assert len(attempts) == failures_before_success + 1

    @pytest.mark.respx(base_url=base_url)
    async def test_follow_redirects(self, respx_mock: MockRouter, async_client: Async__CLIENT__) -> None:
        respx_mock.post("/redirect").mock(return_value=httpx.Response(302, headers={"Location": f"{base_url}/redirected"}))
        respx_mock.get("/redirected").mock(return_value=httpx.Response(200, json={"status": "ok"}))

        response = await async_client.post("/redirect", cast_to=httpx.Response)
        assert response.json() == {"status": "ok"}
