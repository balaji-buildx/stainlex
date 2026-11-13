from __future__ import annotations

from typing import Any, Dict, List, Generic, TypeVar, Optional

import httpx
import pytest

from _stainlex_pkg._models import BaseModel, FinalRequestOptions
from _stainlex_pkg._exceptions import APIStatusError
from _stainlex_pkg._base_client import (
    PageInfo,
    BasePage,
    BaseSyncPage,
    AsyncPaginator,
    BaseAsyncPage,
    SyncAPIClient,
    AsyncAPIClient,
)

_T = TypeVar("_T")

BASE_URL = "http://localhost:4010"

# Two pages of cards, chained by a `cursor` query parameter.
PAGES: Dict[Optional[str], Dict[str, Any]] = {
    None: {"data": [{"id": "a"}, {"id": "b"}], "next_cursor": "p2"},
    "p2": {"data": [{"id": "c"}], "next_cursor": None},
}


class SyncCursorPage(BaseSyncPage[_T], BasePage[_T], Generic[_T]):
    data: List[_T]
    next_cursor: Optional[str] = None

    def _get_page_items(self) -> List[_T]:
        return self.data

    def next_page_info(self) -> Optional[PageInfo]:
        return None if self.next_cursor is None else PageInfo(params={"cursor": self.next_cursor})


class AsyncCursorPage(BaseAsyncPage[_T], BasePage[_T], Generic[_T]):
    data: List[_T]
    next_cursor: Optional[str] = None

    def _get_page_items(self) -> List[_T]:
        return self.data

    def next_page_info(self) -> Optional[PageInfo]:
        return None if self.next_cursor is None else PageInfo(params={"cursor": self.next_cursor})


def _reply(request: httpx.Request) -> httpx.Response:
    return httpx.Response(200, json=PAGES[request.url.params.get("cursor")])


class Acme(SyncAPIClient):
    def _make_status_error(self, err_msg: str, *, body: object, response: httpx.Response) -> APIStatusError:
        return APIStatusError(err_msg, response=response, body=body)


class AsyncAcme(AsyncAPIClient):
    def _make_status_error(self, err_msg: str, *, body: object, response: httpx.Response) -> APIStatusError:
        return APIStatusError(err_msg, response=response, body=body)


def test_a_sync_page_walks_every_item_across_pages() -> None:
    client = Acme(
        version="1",
        base_url=BASE_URL,
        http_client=httpx.Client(transport=httpx.MockTransport(_reply)),
        _strict_response_validation=False,
    )
    page = client.get_api_list("/cards", model=dict, page=SyncCursorPage[Dict[str, Any]])

    assert [item["id"] for item in page] == ["a", "b", "c"]
    assert len(list(page.iter_pages())) == 2


def test_get_next_page_without_one_raises() -> None:
    client = Acme(
        version="1",
        base_url=BASE_URL,
        http_client=httpx.Client(transport=httpx.MockTransport(_reply)),
        _strict_response_validation=False,
    )
    last = client.get_api_list("/cards", model=dict, page=SyncCursorPage[Dict[str, Any]]).get_next_page()

    assert not last.has_next_page()
    with pytest.raises(RuntimeError, match="No next page expected"):
        last.get_next_page()


async def test_an_async_paginator_is_awaitable_and_iterable() -> None:
    client = AsyncAcme(
        version="1",
        base_url=BASE_URL,
        http_client=httpx.AsyncClient(transport=httpx.MockTransport(_reply)),
        _strict_response_validation=False,
    )
    paginator = client.get_api_list("/cards", model=dict, page=AsyncCursorPage[Dict[str, Any]])

    assert isinstance(paginator, AsyncPaginator)
    first = await paginator
    assert [item["id"] for item in first.data] == ["a", "b"]
    assert [item["id"] async for item in client.get_api_list("/cards", model=dict, page=AsyncCursorPage[Dict[str, Any]])] == [
        "a",
        "b",
        "c",
    ]


class Card(BaseModel):
    id: str


def test_a_page_builds_its_items_as_the_item_model() -> None:
    client = Acme(
        version="1",
        base_url=BASE_URL,
        http_client=httpx.Client(transport=httpx.MockTransport(_reply)),
        _strict_response_validation=False,
    )
    page = client.get_api_list("/cards", model=Card, page=SyncCursorPage[Card])

    assert all(isinstance(card, Card) for card in page.data)
    assert [card.id for card in page] == ["a", "b", "c"]


def test_the_next_page_of_a_raw_call_is_requested_without_the_raw_marker() -> None:
    client = Acme(version="1", base_url=BASE_URL, _strict_response_validation=False)
    page = SyncCursorPage[Card].construct(data=[], next_cursor=None)
    page._set_private_attributes(
        client=client,
        model=Card,
        options=FinalRequestOptions.construct(
            method="get", url="/cards", headers={"X-Stainless-Raw-Response": "raw", "x-other": "1"}
        ),
    )

    options = page._info_to_options(PageInfo(params={"cursor": "p2"}))
    assert options.headers == {"x-other": "1"}


def test_page_info_from_a_url_keeps_the_original_query() -> None:
    client = Acme(version="1", base_url=BASE_URL, _strict_response_validation=False)
    page = SyncCursorPage[Dict[str, Any]].construct(data=[], next_cursor=None)
    page._set_private_attributes(
        client=client,
        model=dict,
        options=FinalRequestOptions.construct(method="get", url="/cards", params={"limit": 2}),
    )

    options = page._info_to_options(PageInfo(url=httpx.URL("/cards?cursor=p2")))
    assert options.params == {"limit": "2", "cursor": "p2"}
    assert options.url == "/cards?limit=2&cursor=p2"

