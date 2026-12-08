"""The sync variant's modes (M5 task 424): `Client`, each mode in plain Python, threads for `concurrent`.

A closed client stands in for an abort: the sync client has no cancellation surface.
"""

from __future__ import annotations

import threading
from typing import Any, Dict, List, Callable
from concurrent.futures import ThreadPoolExecutor

from driver_support import (
    DriverFault,
    PreparedCall,
    is_page,
    classify,
    take_chunk,
    to_json_value,
    write_download,
    require_iterable,
    response_outcome,
)


def run_await(prepared: PreparedCall) -> Dict[str, Any]:
    return {"result": to_json_value(prepared.start(None))}


def run_iterate_all(prepared: PreparedCall) -> Dict[str, Any]:
    source = require_iterable(prepared.start(None), "__iter__")
    return {"result": [to_json_value(item) for item in source]}


def run_pages(prepared: PreparedCall) -> Dict[str, Any]:
    pages = []
    page = prepared.start(None)
    while is_page(page):
        pages.append(to_json_value(list(page._get_page_items())))
        page = page.get_next_page() if page.has_next_page() else None
    if page is not None:
        raise DriverFault("the call did not return a page")
    return {"result": pages}


def run_with_response(prepared: PreparedCall) -> Dict[str, Any]:
    response = prepared.start("with_raw_response")
    return response_outcome(response.parse(), response)


def run_consume_stream(prepared: PreparedCall) -> Dict[str, Any]:
    stream = require_iterable(prepared.start(None), "__iter__", "close")
    items: List[Any] = []
    try:
        for item in stream:
            items.append(to_json_value(item))
            if len(items) == prepared.call.get("breakAfter"):
                break
    finally:
        stream.close()
    return {"result": items}


def run_download_to_file(prepared: PreparedCall) -> Dict[str, Any]:
    chunks: List[bytes] = []
    with prepared.start("with_streaming_response") as response:
        for chunk in response.iter_bytes():
            if take_chunk(chunks, chunk, prepared.call.get("readBytes")):
                break
    return write_download(prepared, chunks)


MODES: Dict[str, Callable[[PreparedCall], Dict[str, Any]]] = {
    "await": run_await,
    "iterateAll": run_iterate_all,
    "pages": run_pages,
    "withResponse": run_with_response,
    "consumeStream": run_consume_stream,
    "downloadToFile": run_download_to_file,
}


def settle(run: Callable[[PreparedCall], Dict[str, Any]], prepared: PreparedCall) -> Dict[str, Any]:
    try:
        return run(prepared)
    except DriverFault:
        raise
    except Exception as error:
        return {"error": classify(error)}


def run_concurrent(prepared: PreparedCall) -> Dict[str, Any]:
    concurrency = prepared.call["concurrency"]
    with ThreadPoolExecutor(max_workers=concurrency) as pool:
        runs = [pool.submit(settle, run_await, prepared) for _ in range(concurrency)]
        return {"runs": [run.result() for run in runs]}


def run_abort_after_ms(prepared: PreparedCall, client: Any) -> Dict[str, Any]:
    timer = threading.Timer(prepared.call["abortAfterMs"] / 1000, client.close)
    timer.start()
    try:
        return settle(run_await, prepared)
    finally:
        timer.cancel()


def run_mode(prepared: PreparedCall, client: Any) -> Dict[str, Any]:
    mode = prepared.call["mode"]
    if mode == "abortAfterMs":
        return run_abort_after_ms(prepared, client)
    if mode == "concurrent":
        return run_concurrent(prepared)
    return settle(MODES[mode], prepared)
