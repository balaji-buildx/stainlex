from __future__ import annotations

import asyncio
from typing import List

import httpx

from _stainlex_pkg import Conformance, AsyncConformance
from _stainlex_pkg._decoders.jsonl import JSONLDecoder, AsyncJSONLDecoder
from _stainlex_pkg.types.batch_result import BatchResult

# The `streaming` fixture's `on_event` rules: `[DONE]` ends the stream, anything else is yielded.
BODY = b'{"id":1}\n\n{"id":2}\n[DONE]\n{"id":3}\n'


def _transport(requests: List[httpx.Request]) -> httpx.MockTransport:
    def reply(request: httpx.Request) -> httpx.Response:
        requests.append(request)
        return httpx.Response(200, headers={"content-type": "application/x-jsonl"}, content=BODY)

    return httpx.MockTransport(reply)


def test_results_returns_the_decoder_and_yields_each_line_until_done() -> None:
    requests: List[httpx.Request] = []
    client = Conformance(http_client=httpx.Client(transport=_transport(requests)))

    decoder = client.batches.results("batch_1")

    assert isinstance(decoder, JSONLDecoder)
    results = list(decoder)
    assert [result.id for result in results] == [1, 2]
    assert all(isinstance(result, BatchResult) for result in results)
    assert [(request.method, request.url.path) for request in requests] == [("GET", "/batches/batch_1/results")]


def test_results_refuses_an_empty_batch_id_before_any_request() -> None:
    requests: List[httpx.Request] = []
    client = Conformance(http_client=httpx.Client(transport=_transport(requests)))

    try:
        client.batches.results("")
    except ValueError as error:
        assert str(error) == "Expected a non-empty value for `batch_id` but received ''"
    else:
        raise AssertionError("an empty batch_id is refused")
    assert requests == []


def test_async_results_returns_the_async_decoder_read_with_async_for() -> None:
    requests: List[httpx.Request] = []
    client = AsyncConformance(http_client=httpx.AsyncClient(transport=_transport(requests)))

    async def read() -> List[int]:
        decoder = await client.batches.results("batch_1")
        assert isinstance(decoder, AsyncJSONLDecoder)
        return [result.id async for result in decoder]

    assert asyncio.run(read()) == [1, 2]
    assert len(requests) == 1


def test_results_with_raw_response_parses_to_the_decoder() -> None:
    requests: List[httpx.Request] = []
    client = Conformance(http_client=httpx.Client(transport=_transport(requests)))

    response = client.batches.with_raw_response.results("batch_1")
    decoder = response.parse()

    assert isinstance(decoder, JSONLDecoder)
    assert [result.id for result in decoder] == [1, 2]
