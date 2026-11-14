from __future__ import annotations

import json
import asyncio
from typing import Any, Dict, List, Optional

import httpx

from _stainlex_pkg import Acme, AsyncAcme
from _stainlex_pkg.types.card import Card
from _stainlex_pkg.types.account import Account

# Pages chained by `after` (the `cursor_page` scheme, accounts.list).
ACCOUNT_PAGES: Dict[Optional[str], Dict[str, Any]] = {
    None: {"data": [{"id": "a"}, {"id": "b"}], "next_cursor": "p2", "has_more": True},
    "p2": {"data": [{"id": "c"}], "next_cursor": "p3", "has_more": False},
}

# Pages chained backwards by `ending_before` (the `cursor_id_page` scheme, cards.list).
CARD_PAGES_BACKWARD: Dict[str, Dict[str, Any]] = {
    "z": {"data": [{"id": "x"}, {"id": "y"}], "has_more": True},
    "x": {"data": [{"id": "w"}], "has_more": False},
}

# Pages chained by a `cursor` sent in the JSON body (the `search_page` scheme, charges.search).
CHARGE_PAGES: Dict[Optional[str], Dict[str, Any]] = {
    None: {"data": [{"id": "c1"}], "next_cursor": "s2"},
    "s2": {"data": [{"id": "c2"}], "next_cursor": None},
}


def _invoice_page(number: int) -> Dict[str, Any]:
    """Page `number` of two: the page number scheme, numbered_page with its current page field."""
    return {"page": number, "data": [{"id": f"i{number}"}], "total_pages": 2}


def _transport(requests: List[httpx.Request]) -> httpx.MockTransport:
    def reply(request: httpx.Request) -> httpx.Response:
        request.read()
        requests.append(request)
        params = request.url.params
        path = request.url.path
        if path == "/accounts":
            return httpx.Response(200, json=ACCOUNT_PAGES[params.get("after")])
        if path == "/cards":
            return httpx.Response(200, json=CARD_PAGES_BACKWARD[params["ending_before"]])
        if path == "/charges/search":
            return httpx.Response(200, json=CHARGE_PAGES[json.loads(request.content).get("cursor")])
        if path == "/invoices":
            return httpx.Response(200, json=_invoice_page(int(params.get("page", "1"))))
        return httpx.Response(404, json={})

    return httpx.MockTransport(reply)


def _client(requests: List[httpx.Request]) -> Acme:
    return Acme(http_client=httpx.Client(transport=_transport(requests)))


def _async_client(requests: List[httpx.Request]) -> AsyncAcme:
    return AsyncAcme(http_client=httpx.AsyncClient(transport=_transport(requests)))


def test_a_cursor_list_walks_every_page_and_sends_the_cursor() -> None:
    requests: List[httpx.Request] = []

    accounts = list(_client(requests).accounts.list())

    assert [account.id for account in accounts] == ["a", "b", "c"]
    assert all(isinstance(account, Account) for account in accounts)
    assert [request.url.params.get("after") for request in requests] == [None, "p2"]


def test_a_cursor_id_list_walks_backwards_when_called_with_the_previous_parameter() -> None:
    requests: List[httpx.Request] = []

    cards = list(_client(requests).cards.list(ending_before="z", limit=2))

    assert [card.id for card in cards] == ["x", "y", "w"]
    assert all(isinstance(card, Card) for card in cards)
    assert [request.url.params.get("ending_before") for request in requests] == ["z", "x"]
    assert [request.url.params.get("limit") for request in requests] == ["2", "2"]


def test_a_paginated_post_sends_its_arguments_and_the_next_cursor_in_the_body() -> None:
    requests: List[httpx.Request] = []

    charges = list(_client(requests).charges.search(status="paid"))

    assert [charge.id for charge in charges] == ["c1", "c2"]
    assert [request.method for request in requests] == ["POST", "POST"]
    assert [json.loads(request.content) for request in requests] == [
        {"status": "paid"},
        {"status": "paid", "cursor": "s2"},
    ]


def test_a_page_number_list_stops_at_the_page_count() -> None:
    requests: List[httpx.Request] = []

    invoices = list(_client(requests).invoices.list())

    assert [invoice.id for invoice in invoices] == ["i1", "i2"]
    assert [request.url.params.get("page") for request in requests] == [None, "2"]


def test_the_first_page_is_fetched_by_the_call_and_iterated_by_hand() -> None:
    requests: List[httpx.Request] = []

    first = _client(requests).accounts.list()

    assert len(requests) == 1
    assert [account.id for account in first.data] == ["a", "b"]
    assert first.has_next_page()
    second = first.get_next_page()
    assert [account.id for account in second.data] == ["c"]
    assert not second.has_next_page()


def test_the_async_list_is_iterated_with_async_for() -> None:
    requests: List[httpx.Request] = []

    async def walk() -> List[str]:
        return [account.id async for account in _async_client(requests).accounts.list()]

    assert asyncio.run(walk()) == ["a", "b", "c"]
    assert [request.url.params.get("after") for request in requests] == [None, "p2"]


def test_the_async_list_awaited_is_the_first_page() -> None:
    requests: List[httpx.Request] = []

    async def first_page() -> List[str]:
        page = await _async_client(requests).invoices.list()
        return [invoice.id for invoice in page.data]

    assert asyncio.run(first_page()) == ["i1"]
    assert len(requests) == 1
