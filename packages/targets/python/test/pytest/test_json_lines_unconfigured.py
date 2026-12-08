from __future__ import annotations

import asyncio
from typing import List

import httpx

from _stainlex_pkg import Conformance, AsyncConformance
from _stainlex_pkg.types.batch_record import BatchRecord

# The `streaming-default` fixture has no `on_event` rules, so every line is read plain (F14 contract 6, MB-1).
# The last line ends with no line break.
BODY = b'{"id":1}\n{"id":2}'


def _transport() -> httpx.MockTransport:
    def reply(request: httpx.Request) -> httpx.Response:
        assert (request.method, request.url.path) == ("GET", "/batches/batch_1/export")
        return httpx.Response(200, headers={"content-type": "application/x-jsonl"}, content=BODY)

    return httpx.MockTransport(reply)


def test_export_yields_every_line_and_reads_the_unterminated_last_one() -> None:
    client = Conformance(http_client=httpx.Client(transport=_transport()))

    records = list(client.batches.export("batch_1"))

    assert [record.id for record in records] == [1, 2]
    assert all(isinstance(record, BatchRecord) for record in records)


def test_async_export_yields_the_same_records() -> None:
    client = AsyncConformance(http_client=httpx.AsyncClient(transport=_transport()))

    async def read() -> List[int]:
        return [record.id async for record in await client.batches.export("batch_1")]

    assert asyncio.run(read()) == [1, 2]
