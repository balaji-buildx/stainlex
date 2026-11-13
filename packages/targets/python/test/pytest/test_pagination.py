from __future__ import annotations

from typing import Any, Dict, List, Optional

import httpx
import pytest

from _stainlex_pkg._compat import model_parse
from _stainlex_pkg._models import BaseModel
from _stainlex_pkg._resource import SyncAPIResource
from _stainlex_pkg.pagination import (
    SyncCursorPage,
    AsyncCursorPage,
    SyncCursorIDPage,
    AsyncCursorIDPage,
)
from _stainlex_pkg._exceptions import APIStatusError
from _stainlex_pkg.types.card import Card
from _stainlex_pkg._base_client import SyncAPIClient, AsyncAPIClient, make_request_options

BASE_URL = "http://localhost:4010"

# Two pages of cards chained by the `after` query parameter (the `cursor` scheme).
CURSOR_PAGES: Dict[Optional[str], Dict[str, Any]] = {
    None: {"data": [{"id": "a"}, {"id": "b"}], "next_cursor": "p2", "has_more": True},
    "p2": {"data": [{"id": "c"}], "next_cursor": "p3", "has_more": False},
}

# Pages chained by `starting_after` and, backwards, `ending_before` (the `cursor_id` scheme).
ID_PAGES: Dict[Optional[str], Dict[str, Any]] = {
    None: {"data": [{"id": "a"}, {"id": "b"}], "has_more": True},
    "b": {"data": [{"id": "c"}], "has_more": False},
}
BACKWARD_PAGES: Dict[Optional[str], Dict[str, Any]] = {
    "z": {"data": [{"id": "x"}, {"id": "y"}], "has_more": True},
    "x": {"data": [{"id": "w"}], "has_more": False},
}


@pytest.fixture(autouse=True)
def build_items_as_models(monkeypatch: pytest.MonkeyPatch) -> None:
    """Build a page's items as its model, which the base client does only once `_models` has `construct_type`.

    Until then (task 407) the interim keeps a page's items as dicts, and a `cursor_id` page cannot read
    an id from a dict, so the tests stand in for that step with the model's own validation.
    """
    monkeypatch.setattr(BaseModel, "construct_from", classmethod(lambda cls, data: model_parse(cls, data)))


class Acme(SyncAPIClient):
    def _make_status_error(self, err_msg: str, *, body: object, response: httpx.Response) -> APIStatusError:
        return APIStatusError(err_msg, response=response, body=body)


class AsyncAcme(AsyncAPIClient):
    def _make_status_error(self, err_msg: str, *, body: object, response: httpx.Response) -> APIStatusError:
        return APIStatusError(err_msg, response=response, body=body)


def _transport(requests: List[httpx.Request]) -> httpx.MockTransport:
    def reply(request: httpx.Request) -> httpx.Response:
        requests.append(request)
        params = request.url.params
        if "ending_before" in params:
            return httpx.Response(200, json=BACKWARD_PAGES[params["ending_before"]])
        if "starting_after" in params or request.url.path == "/cards":
            return httpx.Response(200, json=ID_PAGES[params.get("starting_after")])
        return httpx.Response(200, json=CURSOR_PAGES[params.get("after")])

    return httpx.MockTransport(reply)


def _sync_resource(requests: List[httpx.Request]) -> SyncAPIResource:
    client = Acme(
        version="1",
        base_url=BASE_URL,
        http_client=httpx.Client(transport=_transport(requests)),
        _strict_response_validation=False,
    )
    return SyncAPIResource(client)


def _async_client(requests: List[httpx.Request]) -> AsyncAcme:
    return AsyncAcme(
        version="1",
        base_url=BASE_URL,
        http_client=httpx.AsyncClient(transport=_transport(requests)),
        _strict_response_validation=False,
    )


def test_a_cursor_list_walks_two_pages_through_get_api_list() -> None:
    requests: List[httpx.Request] = []
    page = _sync_resource(requests)._get_api_list("/accounts", model=Card, page=SyncCursorPage[Card])

    items = list(page)

    assert [item.id for item in items] == ["a", "b", "c"]
    assert all(isinstance(item, Card) for item in items)
    assert [request.url.params.get("after") for request in requests] == [None, "p2"]


def test_has_more_false_stops_a_page_that_still_names_a_cursor() -> None:
    requests: List[httpx.Request] = []
    page = _sync_resource(requests)._get_api_list(
        "/accounts", model=Card, page=SyncCursorPage[Card], options=make_request_options(extra_query={"after": "p2"})
    )

    assert not page.has_next_page()
    assert [item.id for item in page] == ["c"]
    assert len(requests) == 1


def test_a_cursor_id_list_pages_on_the_last_items_id() -> None:
    requests: List[httpx.Request] = []
    page = _sync_resource(requests)._get_api_list("/cards", model=Card, page=SyncCursorIDPage[Card])

    assert [item.id for item in page] == ["a", "b", "c"]
    assert [request.url.params.get("starting_after") for request in requests] == [None, "b"]


def test_a_cursor_id_list_that_sent_the_previous_parameter_pages_backwards_from_the_first_item() -> None:
    requests: List[httpx.Request] = []
    page = _sync_resource(requests)._get_api_list(
        "/cards",
        model=Card,
        page=SyncCursorIDPage[Card],
        options=make_request_options(extra_query={"ending_before": "z"}),
    )

    assert [item.id for item in page] == ["x", "y", "w"]
    assert [request.url.params.get("ending_before") for request in requests] == ["z", "x"]


async def test_the_async_pages_walk_the_same_way() -> None:
    requests: List[httpx.Request] = []
    client = _async_client(requests)

    cursor_items = [item.id async for item in client.get_api_list("/accounts", model=Card, page=AsyncCursorPage[Card])]
    id_items = [item.id async for item in client.get_api_list("/cards", model=Card, page=AsyncCursorIDPage[Card])]

    assert cursor_items == ["a", "b", "c"]
    assert id_items == ["a", "b", "c"]
    assert [request.url.params.get("starting_after") for request in requests[2:]] == [None, "b"]
