"""The stream runtime as the `streaming-handlers` conformance fixture configures it.

Its `streaming.on_event` rules, in order (first match wins):
  1. data starting `[DONE]`   -> done
  2. event `error`             -> error
  3. event `stop`              -> break
  4. event `ping`              -> continue
  5. event `message`           -> yield, error_property `error`
  6. no `event:` line          -> yield, error_property `error`
Any other event matches nothing and is skipped.
"""

from __future__ import annotations

from typing import List, Iterator, AsyncIterator

import httpx
import pytest

from _stainlex_pkg._models import BaseModel
from _stainlex_pkg._streaming import Stream, AsyncStream, SSEDecoder
from _stainlex_pkg._exceptions import APIError, APIStatusError
from _stainlex_pkg._base_client import SyncAPIClient, AsyncAPIClient
from _stainlex_pkg._decoders.jsonl import JSONLDecoder, AsyncJSONLDecoder

BASE_URL = "http://localhost:4010"


class Event(BaseModel):
    n: int


class _Client(SyncAPIClient):
    def _make_status_error(self, err_msg: str, *, body: object, response: httpx.Response) -> APIStatusError:
        return APIStatusError(err_msg, response=response, body=body)


class _AsyncClient(AsyncAPIClient):
    def _make_status_error(self, err_msg: str, *, body: object, response: httpx.Response) -> APIStatusError:
        return APIStatusError(err_msg, response=response, body=body)


class _Body:
    """An event-stream body served chunk by chunk, counting how many chunks the client read."""

    def __init__(self, chunks: List[str]) -> None:
        self.chunks = [chunk.encode("utf-8") for chunk in chunks]
        self.read = 0

    def __iter__(self) -> Iterator[bytes]:
        for chunk in self.chunks:
            self.read += 1
            yield chunk

    async def __aiter__(self) -> AsyncIterator[bytes]:
        for chunk in self.chunks:
            self.read += 1
            yield chunk

    @property
    def is_drained(self) -> bool:
        return self.read == len(self.chunks)


def _stream(body: _Body) -> Stream[Event]:
    def reply(_: httpx.Request) -> httpx.Response:
        return httpx.Response(200, headers={"content-type": "text/event-stream"}, content=iter(body))

    client = _Client(
        version="1",
        base_url=BASE_URL,
        http_client=httpx.Client(transport=httpx.MockTransport(reply)),
        _strict_response_validation=False,
    )
    return client.get("/events", cast_to=Event, stream=True, stream_cls=Stream[Event])


async def _async_stream(body: _Body) -> AsyncStream[Event]:
    def reply(_: httpx.Request) -> httpx.Response:
        return httpx.Response(200, headers={"content-type": "text/event-stream"}, content=body.__aiter__())

    client = _AsyncClient(
        version="1",
        base_url=BASE_URL,
        http_client=httpx.AsyncClient(transport=httpx.MockTransport(reply)),
        _strict_response_validation=False,
    )
    return await client.get("/events", cast_to=Event, stream=True, stream_cls=AsyncStream[Event])


MESSAGES = ["event: message\ndata: {\"n\":1}\n\n", "data: {\"n\":2}\n\n"]


def test_yield_parses_message_events_and_events_with_no_name() -> None:
    events = list(_stream(_Body(MESSAGES)))

    assert [event.n for event in events] == [1, 2]
    assert all(isinstance(event, Event) for event in events)


def test_yield_raises_when_the_error_property_is_truthy() -> None:
    body = _Body(["event: message\ndata: {\"n\":1}\n\n", "event: message\ndata: {\"error\":{\"message\":\"overloaded\"}}\n\n"])
    stream = _stream(body)

    assert next(stream).n == 1
    with pytest.raises(APIError) as caught:
        next(stream)
    assert caught.value.message == "overloaded"
    assert caught.value.body == {"message": "overloaded"}
    assert not isinstance(caught.value, APIStatusError)


def test_done_stops_yielding_and_reads_the_body_to_its_end() -> None:
    body = _Body([MESSAGES[0], "data: [DONE]\n\n", "event: message\ndata: {\"n\":3}\n\n", "data: {\"n\":4}\n\n"])
    stream = _stream(body)

    assert [event.n for event in stream] == [1]
    assert body.is_drained
    assert stream.response.is_closed


def test_error_raises_an_api_error_carrying_the_event_data() -> None:
    body = _Body(["event: error\ndata: {\"message\":\"overloaded\"}\n\n"])

    with pytest.raises(APIError) as caught:
        list(_stream(body))
    assert caught.value.message == "overloaded"
    assert caught.value.body == {"message": "overloaded"}
    assert not isinstance(caught.value, APIStatusError)


def test_error_with_text_data_carries_the_text() -> None:
    with pytest.raises(APIError) as caught:
        list(_stream(_Body(["event: error\ndata: upstream failed\n\n"])))
    assert caught.value.body == "upstream failed"
    assert caught.value.message == "An error occurred during streaming"


def test_break_stops_and_closes_without_reading_on() -> None:
    body = _Body([MESSAGES[0], "event: stop\ndata: {}\n\n", "event: message\ndata: {\"n\":2}\n\n", "data: {\"n\":3}\n\n"])
    stream = _stream(body)

    assert [event.n for event in stream] == [1]
    assert not body.is_drained
    assert stream.response.is_closed


def test_continue_skips_the_event() -> None:
    body = _Body(["event: ping\ndata: {}\n\n", MESSAGES[0], "event: ping\ndata: not json\n\n", MESSAGES[1]])

    assert [event.n for event in _stream(body)] == [1, 2]


def test_an_event_no_handler_matches_is_skipped() -> None:
    body = _Body(["event: unknown\ndata: {\"n\":9}\n\n", MESSAGES[0]])

    assert [event.n for event in _stream(body)] == [1]


def test_the_first_matching_handler_wins() -> None:
    # A `message` event whose data starts with `[DONE]` matches rule 1 before rule 5.
    body = _Body([MESSAGES[0], "event: message\ndata: [DONE]\n\n", MESSAGES[1]])

    assert [event.n for event in _stream(body)] == [1]
    assert body.is_drained


async def test_the_async_stream_applies_the_same_handlers() -> None:
    done = _Body([MESSAGES[0], "event: ping\ndata: {}\n\n", "data: [DONE]\n\n", MESSAGES[1]])
    assert [event.n async for event in await _async_stream(done)] == [1]
    assert done.is_drained

    stopped = _Body([MESSAGES[0], "event: stop\ndata: {}\n\n", MESSAGES[1], MESSAGES[1]])
    stream = await _async_stream(stopped)
    assert [event.n async for event in stream] == [1]
    assert not stopped.is_drained
    assert stream.response.is_closed

    with pytest.raises(APIError, match="overloaded"):
        [event async for event in await _async_stream(_Body(["event: error\ndata: {\"message\":\"overloaded\"}\n\n"]))]

    failing = _Body([MESSAGES[0], "event: message\ndata: {\"error\":{\"message\":\"overloaded\"}}\n\n"])
    with pytest.raises(APIError) as caught:
        [event async for event in await _async_stream(failing)]
    assert caught.value.body == {"message": "overloaded"}


def test_the_decoder_reads_the_event_stream_fields() -> None:
    decoder = SSEDecoder()
    raw = [b": comment\nevent: update\nid: 7\nretry: 1500\ndata: line one\ndata: line two\n\n", b"data: next\r\n\r\n"]

    first, second = list(decoder.iter_bytes(iter(raw)))

    assert (first.event, first.id, first.retry, first.data) == ("update", "7", 1500, "line one\nline two")
    # The last event id carries over; the event name and retry do not.
    assert (second.event, second.id, second.retry, second.data) == (None, "7", None, "next")


def _jsonl_client(lines: bytes) -> _Client:
    return _Client(
        version="1",
        base_url=BASE_URL,
        http_client=httpx.Client(
            transport=httpx.MockTransport(lambda _: httpx.Response(200, content=lines, headers={"content-type": "application/x-ndjson"}))
        ),
        _strict_response_validation=False,
    )


def test_a_json_lines_body_is_read_line_by_line_into_models() -> None:
    decoder = _jsonl_client(b'{"n":1}\n\n{"n":2}\r\n{"n":3}').get(
        "/results", cast_to=JSONLDecoder[Event], stream=True
    )

    assert isinstance(decoder, JSONLDecoder)
    events = list(decoder)
    assert [event.n for event in events] == [1, 2, 3]
    assert all(isinstance(event, Event) for event in events)


async def test_an_async_json_lines_body_is_read_line_by_line() -> None:
    client = _AsyncClient(
        version="1",
        base_url=BASE_URL,
        http_client=httpx.AsyncClient(transport=httpx.MockTransport(lambda _: httpx.Response(200, content=b'{"n":1}\n{"n":2}\n'))),
        _strict_response_validation=False,
    )
    decoder = await client.get("/results", cast_to=AsyncJSONLDecoder[Event], stream=True)

    assert [event.n async for event in decoder] == [1, 2]


def _jsonl_decoder(lines: bytes) -> JSONLDecoder[Event]:
    decoder = _jsonl_client(lines).get("/results", cast_to=JSONLDecoder[Event], stream=True)
    assert isinstance(decoder, JSONLDecoder)
    return decoder


def test_a_json_lines_done_line_stops_and_reads_the_body_to_its_end() -> None:
    decoder = _jsonl_decoder(b'{"n":1}\n[DONE]\n{"n":2}\n')

    assert [event.n for event in decoder] == [1]
    assert decoder.http_response.is_closed


def test_a_json_lines_error_line_raises_an_api_error_after_the_lines_before_it() -> None:
    decoder = _jsonl_decoder(b'{"n":1}\n{"error":{"message":"overloaded"}}\n{"n":2}\n')
    seen: List[int] = []

    with pytest.raises(APIError) as raised:
        for event in decoder:
            seen.append(event.n)

    assert seen == [1]
    assert raised.value.message == "overloaded"
    assert not isinstance(raised.value, APIStatusError)
    assert raised.value.body == {"message": "overloaded"}


def test_a_json_lines_continue_line_is_skipped() -> None:
    assert [event.n for event in _jsonl_decoder(b'# a note\n{"n":1}\n')] == [1]


def test_a_json_lines_break_line_stops_and_closes_without_reading_on() -> None:
    decoder = _jsonl_decoder(b'{"n":1}\n!stop\n{"n":2}\n')

    assert [event.n for event in decoder] == [1]
    assert decoder.http_response.is_closed


def test_a_json_lines_yield_raises_when_the_error_property_is_truthy() -> None:
    with pytest.raises(APIError) as raised:
        list(_jsonl_decoder(b'{"n":1,"warning":{"message":"careful"}}\n'))

    assert raised.value.message == "careful"


async def _async_jsonl_decoder(lines: bytes) -> AsyncJSONLDecoder[Event]:
    client = _AsyncClient(
        version="1",
        base_url=BASE_URL,
        http_client=httpx.AsyncClient(transport=httpx.MockTransport(lambda _: httpx.Response(200, content=lines))),
        _strict_response_validation=False,
    )
    decoder = await client.get("/results", cast_to=AsyncJSONLDecoder[Event], stream=True)
    assert isinstance(decoder, AsyncJSONLDecoder)
    return decoder


async def test_the_async_json_lines_decoder_applies_the_same_handlers() -> None:
    done = await _async_jsonl_decoder(b'{"n":1}\n[DONE]\n{"n":2}\n')
    assert [event.n async for event in done] == [1]
    assert done.http_response.is_closed

    failing = await _async_jsonl_decoder(b'{"n":1}\n{"error":{"message":"boom"}}\n')
    seen: List[int] = []
    with pytest.raises(APIError) as raised:
        async for event in failing:
            seen.append(event.n)
    assert seen == [1] and raised.value.message == "boom"


def test_an_error_handler_with_an_error_property_carries_that_property() -> None:
    from _stainlex_pkg._streaming import ServerSentEvent, _event_error

    response = httpx.Response(200, request=httpx.Request("GET", BASE_URL))
    with_property = ServerSentEvent(event="error", data='{"detail": {"message": "overloaded"}, "id": 1}')
    without_property = ServerSentEvent(event="error", data='{"message": "busy"}')

    error = _event_error(with_property, "detail", response)
    assert (error.body, error.message) == ({"message": "overloaded"}, "overloaded")

    error = _event_error(without_property, "detail", response)
    assert (error.body, error.message) == ({"message": "busy"}, "busy")
