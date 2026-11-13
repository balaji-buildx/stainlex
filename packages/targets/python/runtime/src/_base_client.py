from __future__ import annotations

import json
import time
import random
import email.utils
from typing import Any, Dict, Type, Union, Mapping, TypeVar, Optional

import httpx

from ._types import Body, Omit, Query, Headers, Timeout, NotGiven, not_given
from ._models import BaseModel
from ._constants import DEFAULT_TIMEOUT, MAX_RETRY_DELAY, DEFAULT_MAX_RETRIES, INITIAL_RETRY_DELAY
from ._exceptions import APIStatusError, APITimeoutError, APIConnectionError

__all__ = ["SyncAPIClient", "make_request_options"]

_ModelT = TypeVar("_ModelT", bound=BaseModel)

_MAX_RETRY_AFTER = 60


def make_request_options(
    *,
    extra_headers: Optional[Headers] = None,
    extra_query: Optional[Query] = None,
    extra_body: Optional[Body] = None,
    timeout: float | httpx.Timeout | None | NotGiven = not_given,
) -> Dict[str, Any]:
    """Create a dict of type RequestOptions without keys of NotGiven values."""
    options: Dict[str, Any] = {}
    if extra_headers is not None:
        options["headers"] = extra_headers
    if extra_body is not None:
        options["extra_json"] = extra_body
    if extra_query is not None:
        options["params"] = extra_query
    if not isinstance(timeout, NotGiven):
        options["timeout"] = timeout
    return options


class SyncAPIClient:
    def __init__(
        self,
        *,
        version: str,
        base_url: Union[str, httpx.URL],
        max_retries: int = DEFAULT_MAX_RETRIES,
        timeout: float | Timeout | None | NotGiven = not_given,
        http_client: Optional[httpx.Client] = None,
        custom_headers: Optional[Mapping[str, str]] = None,
        custom_query: Optional[Mapping[str, object]] = None,
    ) -> None:
        if max_retries is None:
            raise TypeError("max_retries cannot be None; give 0 to turn retries off")
        self._version = version
        self._base_url = self._enforce_trailing_slash(httpx.URL(base_url))
        self.max_retries = max_retries
        self.timeout = DEFAULT_TIMEOUT if isinstance(timeout, NotGiven) else timeout
        self._client = http_client or httpx.Client(timeout=self.timeout, follow_redirects=True)
        self._custom_headers = dict(custom_headers or {})
        self._custom_query = dict(custom_query or {})

    @property
    def base_url(self) -> httpx.URL:
        return self._base_url

    @property
    def auth_headers(self) -> Dict[str, str]:
        return {}

    @property
    def default_headers(self) -> Dict[str, Union[str, Omit]]:
        return {"Accept": "application/json", **self.auth_headers, **self._custom_headers}

    def _make_status_error(self, err_msg: str, *, body: object, response: httpx.Response) -> APIStatusError:
        raise NotImplementedError()

    def get(self, path: str, *, cast_to: Type[_ModelT], options: Mapping[str, Any]) -> _ModelT:
        return self.request(cast_to, "get", path, options)

    def request(self, cast_to: Type[_ModelT], method: str, path: str, options: Mapping[str, Any]) -> _ModelT:
        request = self._build_request(method, path, options)
        response: Optional[httpx.Response] = None
        for retries_taken in range(self.max_retries + 1):
            remaining = self.max_retries - retries_taken
            try:
                response = self._client.send(request)
            except httpx.TimeoutException as error:
                if remaining > 0:
                    self._sleep_before_retry(retries_taken, None)
                    continue
                raise APITimeoutError(request=request) from error
            except httpx.HTTPError as error:
                if remaining > 0:
                    self._sleep_before_retry(retries_taken, None)
                    continue
                raise APIConnectionError(request=request) from error
            if response.is_success:
                break
            if remaining > 0 and self._should_retry(response):
                response.close()
                self._sleep_before_retry(retries_taken, response.headers)
                continue
            raise self._make_status_error_from_response(response)
        assert response is not None, "could not resolve response (should never happen)"
        return cast_to.construct_from(response.json())

    def _build_request(self, method: str, path: str, options: Mapping[str, Any]) -> httpx.Request:
        headers = {**self.default_headers, **options.get("headers", {})}
        sent_headers = {key: value for key, value in headers.items() if not isinstance(value, Omit)}
        params = {**self._custom_query, **options.get("params", {})}
        url = self._base_url.copy_with(raw_path=self._base_url.raw_path + path.lstrip("/").encode("ascii"))
        timeout = options.get("timeout", self.timeout)
        return self._client.build_request(
            method.upper(), url, headers=sent_headers, params=params or None, timeout=timeout
        )

    def _should_retry(self, response: httpx.Response) -> bool:
        should_retry_header = response.headers.get("x-should-retry")
        if should_retry_header == "true":
            return True
        if should_retry_header == "false":
            return False
        return response.status_code in (408, 409, 429) or response.status_code >= 500

    def _sleep_before_retry(self, retries_taken: int, headers: Optional[httpx.Headers]) -> None:
        time.sleep(self._calculate_retry_timeout(retries_taken, headers))

    def _calculate_retry_timeout(self, retries_taken: int, headers: Optional[httpx.Headers]) -> float:
        retry_after = self._parse_retry_after(headers)
        if retry_after is not None and 0 < retry_after <= _MAX_RETRY_AFTER:
            return retry_after
        delay = min(INITIAL_RETRY_DELAY * pow(2.0, retries_taken), MAX_RETRY_DELAY)
        return delay * (1 - 0.25 * random.random())

    def _parse_retry_after(self, headers: Optional[httpx.Headers]) -> Optional[float]:
        if headers is None:
            return None
        try:
            return float(headers["retry-after-ms"]) / 1000
        except (KeyError, ValueError):
            pass
        retry_after = headers.get("retry-after")
        if retry_after is None:
            return None
        try:
            return float(retry_after)
        except ValueError:
            parsed = email.utils.parsedate_tz(retry_after)
            if parsed is None:
                return None
            return float(email.utils.mktime_tz(parsed) - time.time())

    def _make_status_error_from_response(self, response: httpx.Response) -> APIStatusError:
        text = response.read().decode("utf-8", errors="replace").strip()
        body: object = text
        try:
            body = json.loads(text)
            err_msg = f"Error code: {response.status_code} - {body}"
        except ValueError:
            err_msg = text or f"Error code: {response.status_code}"
        return self._make_status_error(err_msg, body=body, response=response)

    @staticmethod
    def _enforce_trailing_slash(url: httpx.URL) -> httpx.URL:
        if url.raw_path.endswith(b"/"):
            return url
        return url.copy_with(raw_path=url.raw_path + b"/")
