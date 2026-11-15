"""What the Python conformance driver's entry point and both mode modules share (M5 task 424).

- The transport guard, the option mapping, the file arguments and the JSON form of a result.
- Error classification by the SDK's exception classes (topic 9) and Standard Webhooks signing.
- `PreparedCall` and `DriverFault`, and the result helpers both clients' modes build on.
"""

from __future__ import annotations

import io
import os
import time
import base64
import hashlib
import hmac
import pathlib
import threading
from typing import Any, Dict, List, Callable, Optional

import httpx

# The file `downloadToFile` writes, in the run's folder.
DOWNLOAD_FILE_NAME = "download.bin"

# Neutral option names whose values are milliseconds in a scenario and seconds in the SDK.
MILLISECOND_OPTIONS = ("timeout",)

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

# Origins are recorded from the threads of a sync `concurrent` call too.
ORIGINS_LOCK = threading.Lock()


class DriverFault(Exception):
    """A call the driver cannot run as the scenario states it; reported as a fault, never an outcome."""


class PreparedCall:
    """One call resolved against the client: how to start a fresh invocation, and the call itself."""

    def __init__(self, call: Dict[str, Any], start: Callable[[Optional[str]], Any], run_directory: str) -> None:
        self.call = call
        self.start = start
        self.run_directory = run_directory


def record(origins: List[str], origin: str) -> None:
    with ORIGINS_LOCK:
        if origin not in origins:
            origins.append(origin)


def install_transport_guard(server_origin: str, host_suffix: str, report: Dict[str, Any]) -> None:
    """Sends every fixture host to the scripted server and refuses any other, recording each origin.

    The request's own URL is restored once the transport is done with it, so httpx's log line names the
    fixture host and not the scripted server.
    """
    server = httpx.URL(server_origin)
    sync_send = httpx.HTTPTransport.handle_request
    async_send = httpx.AsyncHTTPTransport.handle_async_request

    def redirect(request: httpx.Request) -> httpx.URL:
        url = request.url
        origin = f"{url.scheme}://{url.netloc.decode('ascii')}"
        record(report["requestedOrigins"], origin)
        if not url.host.endswith(host_suffix):
            record(report["refusedOrigins"], origin)
            raise httpx.ConnectError(f"conformance: refused origin {origin}", request=request)
        request.url = url.copy_with(scheme=server.scheme, host=server.host, port=server.port)
        return url

    def guarded(self: httpx.HTTPTransport, request: httpx.Request) -> httpx.Response:
        original = redirect(request)
        try:
            return sync_send(self, request)
        finally:
            request.url = original

    async def guarded_async(self: httpx.AsyncHTTPTransport, request: httpx.Request) -> httpx.Response:
        original = redirect(request)
        try:
            return await async_send(self, request)
        finally:
            request.url = original

    httpx.HTTPTransport.handle_request = guarded  # type: ignore[method-assign]
    httpx.AsyncHTTPTransport.handle_async_request = guarded_async  # type: ignore[method-assign]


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


def read_webhook_key(secret: str) -> bytes:
    if secret.startswith(WEBHOOK_KEY_PREFIX):
        return base64.b64decode(secret[len(WEBHOOK_KEY_PREFIX) :])
    return secret.encode()


def sign_webhook(signing: Dict[str, Any]) -> Dict[str, Any]:
    """The signed body and headers of a webhook directive, at this process's clock."""
    payload = signing["payload"]
    key = read_webhook_key(signing["secret"])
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


def open_argument(value: Any, is_content: bool) -> Any:
    """A file argument as the SDK takes it: `FileTypes`, or its content alone where the method takes
    `FileContent` (`is_content`); any other value as it is.

    A `stream` source is an in-memory stream of the file's bytes, so no file handle is left open.
    """
    if not (isinstance(value, dict) and list(value) == ["$file"]):
        return value
    file = value["$file"]
    if file["source"] == "path" and "type" not in file:
        return pathlib.Path(file["path"])
    content = pathlib.Path(file["path"]).read_bytes()
    opened: Any = content if file["source"] == "bytes" else io.BytesIO(content)
    if is_content:
        return opened
    return (file["name"], opened, file["type"]) if "type" in file else (file["name"], opened)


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
    """Whether a value is a page: `_get_page_items` is the pinned SDKs' per-page accessor, on which their
    public `__iter__` and `iter_pages` are built (`O _base_client.py:192@b90fe1f`)."""
    return all(hasattr(value, name) for name in ("_get_page_items", "has_next_page", "get_next_page"))
