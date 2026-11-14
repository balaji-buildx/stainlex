"""The async variant's modes (M5 task 424): `AsyncClient`, each mode with `await` and `async for`,
`gather` for `concurrent`, and a cancelled task for `abortAfterMs`."""

from __future__ import annotations

import asyncio
from typing import Any, Dict, List, Callable, Awaitable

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


async def run_await(prepared: PreparedCall) -> Dict[str, Any]:
    return {"result": to_json_value(await prepared.start(None))}


async def run_iterate_all(prepared: PreparedCall) -> Dict[str, Any]:
    returned = prepared.start(None)
    source = require_iterable(returned if hasattr(returned, "__aiter__") else await returned, "__aiter__")
    return {"result": [to_json_value(item) async for item in source]}


async def run_pages(prepared: PreparedCall) -> Dict[str, Any]:
    pages = []
    page = await prepared.start(None)
    while is_page(page):
        pages.append(to_json_value(list(page._get_page_items())))
        page = await page.get_next_page() if page.has_next_page() else None
    if page is not None:
        raise DriverFault("the call did not return a page")
    return {"result": pages}


async def run_with_response(prepared: PreparedCall) -> Dict[str, Any]:
    response = await prepared.start("with_raw_response")
    return response_outcome(await response.parse(), response)


async def run_consume_stream(prepared: PreparedCall) -> Dict[str, Any]:
    stream = require_iterable(await prepared.start(None), "__aiter__", "close")
    items: List[Any] = []
    try:
        async for item in stream:
            items.append(to_json_value(item))
            if len(items) == prepared.call.get("breakAfter"):
                break
    finally:
        await stream.close()
    return {"result": items}


async def run_download_to_file(prepared: PreparedCall) -> Dict[str, Any]:
    chunks: List[bytes] = []
    async with prepared.start("with_streaming_response") as response:
        async for chunk in response.iter_bytes():
            if take_chunk(chunks, chunk, prepared.call.get("readBytes")):
                break
    return write_download(prepared, chunks)


MODES: Dict[str, Callable[[PreparedCall], Awaitable[Dict[str, Any]]]] = {
    "await": run_await,
    "iterateAll": run_iterate_all,
    "pages": run_pages,
    "withResponse": run_with_response,
    "consumeStream": run_consume_stream,
    "downloadToFile": run_download_to_file,
}


async def settle(run: Callable[[PreparedCall], Awaitable[Dict[str, Any]]], prepared: PreparedCall) -> Dict[str, Any]:
    try:
        return await run(prepared)
    except DriverFault:
        raise
    except Exception as error:
        return {"error": classify(error)}


async def run_concurrent(prepared: PreparedCall) -> Dict[str, Any]:
    runs = [settle(run_await, prepared) for _ in range(prepared.call["concurrency"])]
    return {"runs": list(await asyncio.gather(*runs))}


async def run_abort_after_ms(prepared: PreparedCall) -> Dict[str, Any]:
    task = asyncio.ensure_future(run_await(prepared))
    asyncio.get_running_loop().call_later(prepared.call["abortAfterMs"] / 1000, task.cancel)
    try:
        return await task
    except DriverFault:
        raise
    except (Exception, asyncio.CancelledError) as error:
        return {"error": classify(error)}


async def run_mode(prepared: PreparedCall) -> Dict[str, Any]:
    mode = prepared.call["mode"]
    if mode == "abortAfterMs":
        return await run_abort_after_ms(prepared)
    if mode == "concurrent":
        return await run_concurrent(prepared)
    return await settle(MODES[mode], prepared)
