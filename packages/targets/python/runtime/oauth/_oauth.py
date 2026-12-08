from __future__ import annotations

import time
import base64
import threading
from typing import Dict, Tuple, Generic, TypeVar, Callable, Optional, Sequence
from contextvars import ContextVar
from urllib.parse import quote_plus, urlencode

import anyio
import httpx

from ._types import Omit, RequestOptions
from ._utils import is_dict
from ._exceptions import __CLIENT__Error
from ._base_client import SyncAPIClient, AsyncAPIClient

# How many seconds before its `expires_in` deadline a token is replaced.
_EXPIRY_SKEW = 30

# The event a waiting caller blocks on: a thread's on the sync client, a task's on the async one.
_EventT = TypeVar("_EventT", threading.Event, anyio.Event)

# Reads the client's ID and secret when a token is fetched, so a client changed since keeps its own.
_Credentials = Callable[[], Tuple[Optional[str], Optional[str]]]



class CallState:
    """What one call to the client has done, shared by its attempts: how many were prepared, the token the
    latest carried, and how many times the call was replayed after a 401."""

    def __init__(self) -> None:
        self.attempts = 0
        self.token: Optional[str] = None
        self.replays = 0


# The running call's state: a token request made for the call has a state of its own while it runs.
call_state: ContextVar[Optional[CallState]] = ContextVar("call_state", default=None)


class _Token:
    def __init__(self, access_token: str, expires_at: Optional[float]) -> None:
        self.access_token = access_token
        self.expires_at = expires_at

    def is_fresh(self) -> bool:
        """A token without an expiry stays until a call is rejected."""
        return self.expires_at is None or time.monotonic() < self.expires_at


class _Flight(Generic[_EventT]):
    """The token request one caller makes while the others wait for its outcome."""

    def __init__(self, done: _EventT) -> None:
        self.done: _EventT = done
        self.token: Optional[_Token] = None
        self.error: Optional[Exception] = None


def _scope_key(scopes: Sequence[str]) -> Tuple[str, ...]:
    return tuple(sorted(set(scopes)))


def _parse_token(response: httpx.Response) -> _Token:
    try:
        body: object = response.json()
    except ValueError:
        body = None
    access_token = body.get("access_token") if is_dict(body) else None
    if not is_dict(body) or not isinstance(access_token, str):
        raise __CLIENT__Error("The token endpoint did not answer with an access_token")
    expires_in = body.get("expires_in")
    if isinstance(expires_in, bool) or not isinstance(expires_in, (int, float)):
        return _Token(access_token, None)
    return _Token(access_token, time.monotonic() + expires_in - _EXPIRY_SKEW)


def _token_request_options(
    client_id: Optional[str],
    client_secret: Optional[str],
    omit_headers: Sequence[str],
    omit_params: Sequence[str],
) -> RequestOptions:
    """The token call authenticates with the client pair alone, so none of the client's other credentials leave with it."""
    if client_id is None or client_secret is None:
        raise __CLIENT__Error("A token request needs both the client ID and the client secret to be set")
    pair = f"{quote_plus(client_id)}:{quote_plus(client_secret)}"
    headers: Dict[str, str | Omit] = {name: Omit() for name in omit_headers}
    headers["Authorization"] = f"Basic {base64.b64encode(pair.encode()).decode()}"
    headers["Content-Type"] = "application/x-www-form-urlencoded"
    return {"headers": headers, "params": {name: Omit() for name in omit_params}}


def _token_request_body(scopes: Tuple[str, ...]) -> bytes:
    fields = {"grant_type": "client_credentials"}
    if scopes:
        fields["scope"] = " ".join(scopes)
    return urlencode(fields).encode()


class OAuthTokens:
    """The client credentials tokens of one client: one per set of scopes, fetched on first use, shared by
    the callers that ask while it is fetched, and replaced shortly before it expires."""

    def __init__(
        self,
        client: SyncAPIClient,
        token_url: str,
        credentials: _Credentials,
        omit_headers: Sequence[str],
        omit_params: Sequence[str],
    ) -> None:
        self._client = client
        self._token_url = token_url
        self._credentials = credentials
        self._omit_headers = omit_headers
        self._omit_params = omit_params
        self._lock = threading.Lock()
        self._tokens: Dict[Tuple[str, ...], _Token] = {}
        self._flights: Dict[Tuple[str, ...], _Flight[threading.Event]] = {}

    def get(self, scopes: Sequence[str]) -> str:
        """The access token for these scopes: the cached one while it is fresh, else a new one."""
        key = _scope_key(scopes)
        while True:
            with self._lock:
                token = self._tokens.get(key)
                if token is not None and token.is_fresh():
                    return token.access_token
                flight = self._flights.get(key)
                is_leader = flight is None
                if flight is None:
                    flight = self._flights[key] = _Flight(threading.Event())
            if is_leader:
                return self._lead(key, flight)
            flight.done.wait()
            if flight.error is not None:
                raise flight.error
            if flight.token is not None:
                return flight.token.access_token

    def discard(self, access_token: str) -> None:
        """Forgets a token the API rejected, if it is still the cached one."""
        with self._lock:
            for key, token in list(self._tokens.items()):
                if token.access_token == access_token:
                    del self._tokens[key]

    def _lead(self, key: Tuple[str, ...], flight: _Flight[threading.Event]) -> str:
        try:
            token = self._fetch(key)
            flight.token = token
            with self._lock:
                self._tokens[key] = token
            return token.access_token
        except Exception as error:
            flight.error = error
            raise
        finally:
            with self._lock:
                del self._flights[key]
            flight.done.set()

    def _fetch(self, scopes: Tuple[str, ...]) -> _Token:
        client_id, client_secret = self._credentials()
        response = self._client.post(
            self._token_url,
            cast_to=httpx.Response,
            content=_token_request_body(scopes),
            options=_token_request_options(client_id, client_secret, self._omit_headers, self._omit_params),
        )
        return _parse_token(response)


class AsyncOAuthTokens:
    """The client credentials tokens of one async client, with the behaviour of `OAuthTokens`."""

    def __init__(
        self,
        client: AsyncAPIClient,
        token_url: str,
        credentials: _Credentials,
        omit_headers: Sequence[str],
        omit_params: Sequence[str],
    ) -> None:
        self._client = client
        self._token_url = token_url
        self._credentials = credentials
        self._omit_headers = omit_headers
        self._omit_params = omit_params
        self._tokens: Dict[Tuple[str, ...], _Token] = {}
        self._flights: Dict[Tuple[str, ...], _Flight[anyio.Event]] = {}

    async def get(self, scopes: Sequence[str]) -> str:
        """The access token for these scopes: the cached one while it is fresh, else a new one."""
        key = _scope_key(scopes)
        while True:
            token = self._tokens.get(key)
            if token is not None and token.is_fresh():
                return token.access_token
            flight = self._flights.get(key)
            if flight is None:
                flight = self._flights[key] = _Flight(anyio.Event())
                return await self._lead(key, flight)
            await flight.done.wait()
            if flight.error is not None:
                raise flight.error
            if flight.token is not None:
                return flight.token.access_token

    def discard(self, access_token: str) -> None:
        """Forgets a token the API rejected, if it is still the cached one."""
        for key, token in list(self._tokens.items()):
            if token.access_token == access_token:
                del self._tokens[key]

    async def _lead(self, key: Tuple[str, ...], flight: _Flight[anyio.Event]) -> str:
        try:
            token = await self._fetch(key)
            flight.token = token
            self._tokens[key] = token
            return token.access_token
        except Exception as error:
            flight.error = error
            raise
        finally:
            del self._flights[key]
            flight.done.set()

    async def _fetch(self, scopes: Tuple[str, ...]) -> _Token:
        client_id, client_secret = self._credentials()
        response = await self._client.post(
            self._token_url,
            cast_to=httpx.Response,
            content=_token_request_body(scopes),
            options=_token_request_options(client_id, client_secret, self._omit_headers, self._omit_params),
        )
        return _parse_token(response)
