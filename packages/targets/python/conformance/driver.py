"""The Python conformance driver (F20, D69; M5 task 424): runs one scenario's calls through the fixture's SDK.

Usage: python driver.py <sync|async> <input.json> <report.json>

- The fixture's SDK is installed into the venv this script runs on (the prepare commands); its import
  name is the one package under `<root>/sdk/src`, where the fixture root is two folders above this file.
- The name map is `<root>/conformance/name-map.json`. A call's target is walked by its member path,
  and every argument is passed by keyword: the scenario's wire name, renamed by `argumentNames`.
- The `sync` variant builds `Client`; the `async` variant builds `AsyncClient` and runs every call
  under one `asyncio` loop, with `await` and `async for` throughout.
- Before the SDK is imported, httpx's sync and async transports are guarded: every origin is recorded
  once, a host ending in the fixture suffix is sent to the scripted server, and any other is refused.
- The neutral client option `log_level` is no constructor option in Python: it sets the level of the
  SDK's logger and httpx's, as `<PREFIX>_LOG` does (`O _utils/_logs.py:17-25@b90fe1f`).
- The report is written to the last argument, and the process exits 0: a call's error is an outcome,
  not a driver failure.
"""

from __future__ import annotations

import os
import sys
import json
import time
import base64
import asyncio
import hashlib
import hmac
import logging
import pathlib
import importlib
import threading
from typing import Any, Dict, List, Callable, Optional
from concurrent.futures import ThreadPoolExecutor

import httpx

FIXTURE_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SDK_SOURCE = os.path.join(FIXTURE_ROOT, "sdk", "src")

RUN_VARIANTS = ("sync", "async")

# The file `downloadToFile` writes, in the run's folder.
DOWNLOAD_FILE_NAME = "download.bin"

# Neutral option names whose values are milliseconds in a scenario and seconds in the SDK.
MILLISECOND_OPTIONS = ("timeout",)

# The neutral client option that sets the log level, and the logging level of each of its values.
LOG_LEVEL_OPTION = "log_level"
LOG_LEVELS = {
    "debug": logging.DEBUG,
    "info": logging.INFO,
    "warn": logging.WARNING,
    "error": logging.ERROR,
    "off": logging.CRITICAL + 1,
}

# The client's verb helpers, which a target names when the name map has no method of that name (F18
# contract 3), and the base client's `RequestOptions` key of each neutral request option they take.
VERB_HELPERS = ("get", "post", "put", "patch", "delete")
VERB_OPTION_KEYS = {"headers": "headers", "query": "params", "timeout": "timeout", "body": "extra_json"}

# The modes that need the request options argument, which a webhook-unwrap method does not take.
REQUEST_MODES = ("abortAfterMs", "downloadToFile", "withResponse")

# Exception classes by neutral kind, nearest first: a subclass before its base (topic 9).
ERROR_KIND_RULES = (
    ("CancelledError", "abort"),
    ("APITimeoutError", "timeout"),
    ("APIConnectionError", "connection"),
)

# The neutral key of each keyed error class, found nearest first. `APIStatusError` is a status with
# no class of its own; a status-less `APIError` is a stream's error event (ruling ON-62).
ERROR_CLASS_KEYS = {
    "BadRequestError": "bad_request",
    "AuthenticationError": "authentication",
    "PermissionDeniedError": "permission_denied",
    "NotFoundError": "not_found",
    "ConflictError": "conflict",
    "UnprocessableEntityError": "unprocessable_entity",
    "RateLimitError": "rate_limit",
    "InternalServerError": "internal_server",
    "APIStatusError": "api",
    "APIError": "api",
    "WebhookVerificationError": "webhook_verification",
}

# Standard Webhooks signing, as the TypeScript driver signs (F17, MB-16).
WEBHOOK_ID = "msg_conformance"
WEBHOOK_KEY_PREFIX = "whsec_"
WEBHOOK_WRONG_KEY = b"stainlex-conformance-wrong-key"


class DriverFault(Exception):
    """A call the driver cannot run as the scenario states it; reported as a fault, never an outcome."""


class PreparedCall:
    """One call resolved against the client: how to start a fresh invocation, and the call itself."""

    def __init__(self, call: Dict[str, Any], start: Callable[[Optional[str]], Any], run_directory: str) -> None:
        self.call = call
        self.start = start
        self.run_directory = run_directory


class RecordingHandler(logging.Handler):
    """Records each log line as its level, then its message as printed."""

    def __init__(self, lines: List[str]) -> None:
        super().__init__(logging.DEBUG)
        self.lines = lines

    def emit(self, record: logging.LogRecord) -> None:
        self.lines.append(f"{record.levelname.lower()} {record.getMessage()}")


def record(origins: List[str], origin: str) -> None:
    if origin not in origins:
        origins.append(origin)


def install_transport_guard(server_origin: str, host_suffix: str, report: Dict[str, Any]) -> None:
    server = httpx.URL(server_origin)
    sync_send = httpx.HTTPTransport.handle_request
    async_send = httpx.AsyncHTTPTransport.handle_async_request

    def redirect(request: httpx.Request) -> None:
        url = request.url
        origin = f"{url.scheme}://{url.netloc.decode('ascii')}"
        record(report["requestedOrigins"], origin)
        if not url.host.endswith(host_suffix):
            record(report["refusedOrigins"], origin)
            raise httpx.ConnectError(f"conformance: refused origin {origin}", request=request)
        request.url = url.copy_with(scheme=server.scheme, host=server.host, port=server.port)

    def guarded(self: httpx.HTTPTransport, request: httpx.Request) -> httpx.Response:
        redirect(request)
        return sync_send(self, request)

    async def guarded_async(self: httpx.AsyncHTTPTransport, request: httpx.Request) -> httpx.Response:
        redirect(request)
        return await async_send(self, request)

    httpx.HTTPTransport.handle_request = guarded  # type: ignore[method-assign]
    httpx.AsyncHTTPTransport.handle_async_request = guarded_async  # type: ignore[method-assign]


def find_package_name() -> str:
    packages = sorted(
        name for name in os.listdir(SDK_SOURCE) if os.path.isfile(os.path.join(SDK_SOURCE, name, "__init__.py"))
    )
    if len(packages) != 1:
        raise RuntimeError(f"expected one package under {SDK_SOURCE}, found {packages}")
    return packages[0]


def capture_logs(package_name: str, level: Optional[int], lines: Optional[List[str]]) -> None:
    for name in (package_name, "httpx"):
        logger = logging.getLogger(name)
        if level is not None:
            logger.setLevel(level)
        if lines is not None:
            logger.addHandler(RecordingHandler(lines))


def map_options(options: Dict[str, Any], pairs: List[Dict[str, str]], faults: List[str]) -> Dict[str, Any]:
    names = {pair["neutral"]: pair["target"] for pair in pairs}
    mapped: Dict[str, Any] = {}
    for neutral, value in options.items():
        if neutral not in names:
            faults.append(f"unknown option {neutral}")
            continue
        mapped[names[neutral]] = value / 1000 if neutral in MILLISECOND_OPTIONS else value
    return mapped


def classify(error: BaseException) -> Dict[str, Any]:
    class_names = [cls.__name__ for cls in type(error).__mro__]
    status = getattr(error, "status_code", None)
    kind = next((kind for name, kind in ERROR_KIND_RULES if name in class_names), None)
    if kind is None:
        kind = "status" if isinstance(status, int) else "client"
    error_class = None
    if kind in ("status", "client"):
        error_class = next((ERROR_CLASS_KEYS[name] for name in class_names if name in ERROR_CLASS_KEYS), None)
    request_id = getattr(error, "request_id", None)
    return {
        "kind": kind,
        "className": type(error).__name__,
        "message": str(error),
        "status": status if isinstance(status, int) else None,
        "requestID": request_id if isinstance(request_id, str) else None,
        "errorClass": error_class,
    }


def to_json_value(value: Any) -> Any:
    if hasattr(value, "to_dict"):
        return value.to_dict(mode="json")
    if isinstance(value, (list, tuple)):
        return [to_json_value(item) for item in value]
    if isinstance(value, dict):
        return {key: to_json_value(item) for key, item in value.items()}
    return value


def sign_content(key: bytes, timestamp: int, payload: str) -> str:
    digest = hmac.new(key, f"{WEBHOOK_ID}.{timestamp}.{payload}".encode(), hashlib.sha256).digest()
    return base64.b64encode(digest).decode("ascii")


def sign_webhook(signing: Dict[str, Any]) -> Dict[str, Any]:
    secret, payload = signing["secret"], signing["payload"]
    key = base64.b64decode(secret[len(WEBHOOK_KEY_PREFIX) :]) if secret.startswith(WEBHOOK_KEY_PREFIX) else secret.encode()
    timestamp = int(time.time()) + signing["timestampOffsetSeconds"]
    signers = {"valid": (key, timestamp), "stale": (key, timestamp - 1), "wrongKey": (WEBHOOK_WRONG_KEY, timestamp)}
    entries = []
    for kind in signing["signatures"]:
        if kind not in signers:
            raise DriverFault(f"webhook signature '{kind}' is not valid, stale or wrongKey")
        entries.append(f"v1,{sign_content(*signers[kind], payload)}")
    headers = {"webhook-id": WEBHOOK_ID, "webhook-timestamp": str(timestamp), "webhook-signature": " ".join(entries)}
    for name in signing.get("omitHeaders", []):
        headers.pop(name, None)
    body = chr(ord(payload[0]) ^ 1) + payload[1:] if signing.get("alterBodyAfterSigning") else payload
    return {"body": body, "headers": headers}


def open_argument(value: Any) -> Any:
    """A file argument as the SDK takes it (`FileTypes`); any other value as it is."""
    if not (isinstance(value, dict) and list(value) == ["$file"]):
        return value
    file = value["$file"]
    if file["source"] == "path" and "type" not in file:
        return pathlib.Path(file["path"])
    if file["source"] == "bytes":
        content: Any = pathlib.Path(file["path"]).read_bytes()
    else:
        content = open(file["path"], "rb")
    return (file["name"], content, file["type"]) if "type" in file else (file["name"], content)


def check_mode(call: Dict[str, Any]) -> None:
    mode = call["mode"]
    if mode not in SYNC_MODES:
        raise DriverFault(f"mode '{mode}' is not available in this driver")
    if mode == "abortAfterMs" and "abortAfterMs" not in call:
        raise DriverFault("mode abortAfterMs needs abortAfterMs")
    if mode == "concurrent" and "concurrency" not in call:
        raise DriverFault("mode concurrent needs concurrency")


def check_call_shape(entry: Dict[str, Any], call: Dict[str, Any]) -> None:
    subject = f"target '{call['target']}'"
    if call.get("webhook") is not None and entry["callShape"] != "webhookUnwrap":
        raise DriverFault(f"{subject} is not a webhook-unwrap method, so it takes no webhook directive")
    if entry["hasRequestOptionsArgument"]:
        return
    if call.get("requestOptions"):
        raise DriverFault(f"{subject} takes no request options")
    if call["mode"] in REQUEST_MODES:
        raise DriverFault(f"{subject} takes no request options, so mode {call['mode']} cannot run")


def map_arguments(entry: Dict[str, Any], args: Dict[str, Any]) -> Dict[str, Any]:
    names = {pair["neutral"]: pair["target"] for pair in entry["argumentNames"]}
    unknown = [name for name in args if name not in names]
    if unknown:
        raise DriverFault(f"target '{entry['neutral']}' takes no argument {', '.join(unknown)}")
    return {names[name]: value for name, value in args.items()}


def walk(client: Any, member_path: List[str], wrapper: Optional[str]) -> Any:
    owner = client
    for name in member_path[:-1]:
        owner = getattr(owner, name)
    if wrapper is not None:
        owner = getattr(owner, wrapper)
    return getattr(owner, member_path[-1])


def prepare_method(client: Any, entry: Dict[str, Any], call: Dict[str, Any], context: Dict[str, Any]) -> PreparedCall:
    check_call_shape(entry, call)
    args = dict(call.get("args", {}))
    if call.get("webhook") is not None:
        args.update(sign_webhook(call["webhook"]))
    keywords = map_arguments(entry, args)
    faults: List[str] = []
    options = map_options(call.get("requestOptions", {}), context["name_map"]["requestOptions"], faults)
    if faults:
        raise DriverFault("; ".join(f"request {fault}" for fault in faults))
    try:
        walk(client, entry["memberPath"], None)
    except AttributeError as error:
        raise DriverFault(f"the SDK has no method {'.'.join(entry['memberPath'])}: {error}") from error

    def start(wrapper: Optional[str]) -> Any:
        opened = {name: open_argument(value) for name, value in keywords.items()}
        return walk(client, entry["memberPath"], wrapper)(**opened, **options)

    return PreparedCall(call, start, context["run_directory"])


def prepare_verb(client: Any, call: Dict[str, Any], context: Dict[str, Any]) -> PreparedCall:
    verb = call["target"]
    args = call.get("args", {})
    if not isinstance(args.get("path"), str):
        raise DriverFault(f"target '{verb}' needs a text args.path")
    if verb == "get" and "body" in args:
        raise DriverFault("target 'get' takes no body")
    options: Dict[str, Any] = {}
    for neutral, value in call.get("requestOptions", {}).items():
        if neutral not in VERB_OPTION_KEYS:
            raise DriverFault(f"request unknown option {neutral}")
        options[VERB_OPTION_KEYS[neutral]] = value / 1000 if neutral in MILLISECOND_OPTIONS else value
    if "query" in args:
        options["params"] = {**args["query"], **options.get("params", {})}
    keywords: Dict[str, Any] = {"cast_to": object, "options": options}
    if "body" in args:
        keywords["body"] = args["body"]

    def start(wrapper: Optional[str]) -> Any:
        if wrapper is not None:
            raise DriverFault(f"target '{verb}' has no {wrapper}")
        return getattr(client, verb)(args["path"], **keywords)

    return PreparedCall(call, start, context["run_directory"])


def prepare_call(client: Any, call: Dict[str, Any], context: Dict[str, Any]) -> Optional[PreparedCall]:
    """The call ready to run, or `None` for a target the name map lacks (the outcome `missing`)."""
    check_mode(call)
    entry = next((method for method in context["name_map"]["methods"] if method["neutral"] == call["target"]), None)
    if entry is not None:
        return prepare_method(client, entry, call, context)
    if call["target"] in VERB_HELPERS:
        return prepare_verb(client, call, context)
    return None


def write_download(prepared: PreparedCall, chunks: List[bytes]) -> Dict[str, Any]:
    path = os.path.join(prepared.run_directory, DOWNLOAD_FILE_NAME)
    with open(path, "wb") as file:
        for chunk in chunks:
            file.write(chunk)
    written = pathlib.Path(path).read_bytes()
    return {"result": {"bytesWritten": len(written), "sha256": hashlib.sha256(written).hexdigest()}}


def take_chunk(chunks: List[bytes], chunk: bytes, read_bytes: Optional[int]) -> bool:
    """Keeps a chunk, cut at `read_bytes`; says whether the download stops there."""
    if read_bytes is None:
        chunks.append(chunk)
        return False
    remaining = read_bytes - sum(len(kept) for kept in chunks)
    chunks.append(chunk[:remaining])
    return len(chunk) >= remaining


def response_outcome(data: Any, response: Any) -> Dict[str, Any]:
    headers = {name.lower(): value for name, value in response.headers.items()}
    return {"result": to_json_value(data), "response": {"status": response.status_code, "headers": headers}}


def require_iterable(source: Any, *methods: str) -> Any:
    if not all(hasattr(source, method) for method in methods):
        raise DriverFault("the call did not return something to iterate")
    return source


def is_page(value: Any) -> bool:
    return all(hasattr(value, name) for name in ("_get_page_items", "has_next_page", "get_next_page"))


# The sync variant: `Client`, each mode in plain Python, threads for `concurrent`.


def run_await(prepared: PreparedCall) -> Dict[str, Any]:
    return {"result": to_json_value(prepared.start(None))}


def run_iterate_all(prepared: PreparedCall) -> Dict[str, Any]:
    source = require_iterable(prepared.start(None), "__iter__")
    return {"result": [to_json_value(item) for item in source]}


def run_pages(prepared: PreparedCall) -> Dict[str, Any]:
    pages = []
    page = prepared.start(None)
    while is_page(page):
        # A page's items, whatever field its scheme keeps them in (`O _base_client.py` `BasePage`).
        pages.append(to_json_value(list(page._get_page_items())))
        page = page.get_next_page() if page.has_next_page() else None
    if page is not None:
        raise DriverFault("the call did not return a page")
    return {"result": pages}


def run_with_response(prepared: PreparedCall) -> Dict[str, Any]:
    response = prepared.start("with_raw_response")
    return response_outcome(response.parse(), response)


def run_concurrent(prepared: PreparedCall) -> Dict[str, Any]:
    with ThreadPoolExecutor(max_workers=prepared.call["concurrency"]) as pool:
        runs = [pool.submit(settle, run_await, prepared) for _ in range(prepared.call["concurrency"])]
        return {"runs": [run.result() for run in runs]}


def run_abort_after_ms(prepared: PreparedCall, client: Any) -> Dict[str, Any]:
    timer = threading.Timer(prepared.call["abortAfterMs"] / 1000, client.close)
    timer.start()
    try:
        return settle(run_await, prepared)
    finally:
        timer.cancel()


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


SYNC_MODES: Dict[str, Callable[[PreparedCall], Dict[str, Any]]] = {
    "await": run_await,
    "iterateAll": run_iterate_all,
    "pages": run_pages,
    "withResponse": run_with_response,
    "concurrent": run_concurrent,
    "consumeStream": run_consume_stream,
    "downloadToFile": run_download_to_file,
    "abortAfterMs": run_await,
}


def settle(run: Callable[[PreparedCall], Dict[str, Any]], prepared: PreparedCall) -> Dict[str, Any]:
    try:
        return run(prepared)
    except DriverFault:
        raise
    except Exception as error:
        return {"error": classify(error)}


def run_sync_call(client: Any, call: Dict[str, Any], context: Dict[str, Any]) -> Dict[str, Any]:
    if "waitMs" in call:
        time.sleep(call["waitMs"] / 1000)
    prepared = prepare_call(client, call, context)
    if prepared is None:
        return {"missing": True}
    if call["mode"] == "abortAfterMs":
        return run_abort_after_ms(prepared, client)
    if call["mode"] == "concurrent":
        return run_concurrent(prepared)
    return settle(SYNC_MODES[call["mode"]], prepared)


# The async variant: `AsyncClient`, each mode with `await` and `async for`, `gather` for `concurrent`.


async def run_await_async(prepared: PreparedCall) -> Dict[str, Any]:
    return {"result": to_json_value(await prepared.start(None))}


async def run_iterate_all_async(prepared: PreparedCall) -> Dict[str, Any]:
    returned = prepared.start(None)
    source = require_iterable(returned if hasattr(returned, "__aiter__") else await returned, "__aiter__")
    return {"result": [to_json_value(item) async for item in source]}


async def run_pages_async(prepared: PreparedCall) -> Dict[str, Any]:
    pages = []
    page = await prepared.start(None)
    while is_page(page):
        pages.append(to_json_value(list(page._get_page_items())))
        page = await page.get_next_page() if page.has_next_page() else None
    if page is not None:
        raise DriverFault("the call did not return a page")
    return {"result": pages}


async def run_with_response_async(prepared: PreparedCall) -> Dict[str, Any]:
    response = await prepared.start("with_raw_response")
    return response_outcome(await response.parse(), response)


async def run_concurrent_async(prepared: PreparedCall) -> Dict[str, Any]:
    runs = [settle_async(run_await_async, prepared) for _ in range(prepared.call["concurrency"])]
    return {"runs": list(await asyncio.gather(*runs))}


async def run_abort_after_ms_async(prepared: PreparedCall) -> Dict[str, Any]:
    task = asyncio.ensure_future(run_await_async(prepared))
    asyncio.get_running_loop().call_later(prepared.call["abortAfterMs"] / 1000, task.cancel)
    try:
        return await task
    except DriverFault:
        raise
    except (Exception, asyncio.CancelledError) as error:
        return {"error": classify(error)}


async def run_consume_stream_async(prepared: PreparedCall) -> Dict[str, Any]:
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


async def run_download_to_file_async(prepared: PreparedCall) -> Dict[str, Any]:
    chunks: List[bytes] = []
    async with prepared.start("with_streaming_response") as response:
        async for chunk in response.iter_bytes():
            if take_chunk(chunks, chunk, prepared.call.get("readBytes")):
                break
    return write_download(prepared, chunks)


ASYNC_MODES = {
    "await": run_await_async,
    "iterateAll": run_iterate_all_async,
    "pages": run_pages_async,
    "withResponse": run_with_response_async,
    "consumeStream": run_consume_stream_async,
    "downloadToFile": run_download_to_file_async,
}


async def settle_async(run: Callable[[PreparedCall], Any], prepared: PreparedCall) -> Dict[str, Any]:
    try:
        return await run(prepared)
    except DriverFault:
        raise
    except Exception as error:
        return {"error": classify(error)}


async def run_async_call(client: Any, call: Dict[str, Any], context: Dict[str, Any]) -> Dict[str, Any]:
    if "waitMs" in call:
        await asyncio.sleep(call["waitMs"] / 1000)
    prepared = prepare_call(client, call, context)
    if prepared is None:
        return {"missing": True}
    if call["mode"] == "abortAfterMs":
        return await run_abort_after_ms_async(prepared)
    if call["mode"] == "concurrent":
        return await run_concurrent_async(prepared)
    return await settle_async(ASYNC_MODES[call["mode"]], prepared)


def run_sync(client: Any, calls: List[Dict[str, Any]], context: Dict[str, Any], report: Dict[str, Any]) -> None:
    for index, call in enumerate(calls):
        try:
            report["outcomes"].append(run_sync_call(client, call, context))
        except DriverFault as fault:
            report["faults"].append(f"call {index}: {fault}")
            report["outcomes"].append({})


async def run_async(client: Any, calls: List[Dict[str, Any]], context: Dict[str, Any], report: Dict[str, Any]) -> None:
    for index, call in enumerate(calls):
        try:
            report["outcomes"].append(await run_async_call(client, call, context))
        except DriverFault as fault:
            report["faults"].append(f"call {index}: {fault}")
            report["outcomes"].append({})


def run_driver(variant: str, input_path: str, report_path: str) -> None:
    with open(input_path, encoding="utf-8") as file:
        driver_input = json.load(file)
    with open(os.path.join(FIXTURE_ROOT, "conformance", "name-map.json"), encoding="utf-8") as file:
        name_map = json.load(file)
    report: Dict[str, Any] = {"outcomes": [], "requestedOrigins": [], "refusedOrigins": [], "faults": [], "logs": []}
    calls = driver_input["calls"]
    install_transport_guard(driver_input["serverOrigin"], driver_input["fixtureHostSuffix"], report)
    package_name = find_package_name()
    client_options = dict(driver_input["clientOptions"])
    log_level = client_options.pop(LOG_LEVEL_OPTION, None)
    options = map_options(client_options, name_map["clientOptions"], report["faults"])
    if log_level is not None and log_level not in LOG_LEVELS:
        report["faults"].append(f"unknown log_level {log_level}")
    if report["faults"]:
        report["outcomes"] = [{} for _ in calls]
    else:
        level = LOG_LEVELS.get(log_level) if log_level is not None else None
        capture_logs(package_name, level, report["logs"] if driver_input.get("captureLogs") else None)
        run_calls(importlib.import_module(package_name), variant, options, calls, report, os.path.dirname(input_path), name_map)
    with open(report_path, "w", encoding="utf-8") as file:
        json.dump(report, file)


def run_calls(
    sdk: Any,
    variant: str,
    options: Dict[str, Any],
    calls: List[Dict[str, Any]],
    report: Dict[str, Any],
    run_directory: str,
    name_map: Dict[str, Any],
) -> None:
    context = {"name_map": name_map, "run_directory": run_directory}
    try:
        client = (sdk.AsyncClient if variant == "async" else sdk.Client)(**options)
    except Exception as error:
        report["outcomes"] = [{"error": classify(error)} for _ in calls]
        return
    if variant == "async":
        asyncio.run(run_async(client, calls, context, report))
    else:
        run_sync(client, calls, context, report)


if __name__ == "__main__":
    if len(sys.argv) != 4 or sys.argv[1] not in RUN_VARIANTS:
        raise SystemExit("usage: driver.py <sync|async> <input.json> <report.json>")
    run_driver(sys.argv[1], sys.argv[2], sys.argv[3])
