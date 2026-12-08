from __future__ import annotations

import asyncio
from typing import Any, Dict, List

import httpx

from _stainlex_pkg import Acme, AsyncAcme
from _stainlex_pkg.types.card import Card

# 25 cards, served 10 to a page after `starting_after` (F13 acceptance 1).
CARD_IDS = [f"card_{index}" for index in range(1, 26)]
PAGE_SIZE = 10


def _transport(requests: List[httpx.Request]) -> httpx.MockTransport:
    def reply(request: httpx.Request) -> httpx.Response:
        requests.append(request)
        after = request.url.params.get("starting_after")
        start = 0 if after is None else CARD_IDS.index(after) + 1
        ids = CARD_IDS[start : start + PAGE_SIZE]
        body: Dict[str, Any] = {"data": [{"id": card_id} for card_id in ids], "has_more": start + PAGE_SIZE < len(CARD_IDS)}
        return httpx.Response(200, json=body)

    return httpx.MockTransport(reply)


def test_list_cards_yields_25_items_in_3_requests_after_items_10_and_20() -> None:
    requests: List[httpx.Request] = []
    client = Acme(http_client=httpx.Client(transport=_transport(requests)))

    cards = list(client.cards.list_cards())

    assert [card.id for card in cards] == CARD_IDS
    assert all(isinstance(card, Card) for card in cards)
    assert [request.url.params.get("starting_after") for request in requests] == [None, "card_10", "card_20"]


def test_list_cards_async_yields_the_same_items() -> None:
    requests: List[httpx.Request] = []
    client = AsyncAcme(http_client=httpx.AsyncClient(transport=_transport(requests)))

    async def walk() -> List[str]:
        return [card.id async for card in client.cards.list_cards()]

    assert asyncio.run(walk()) == CARD_IDS
    assert len(requests) == 3
