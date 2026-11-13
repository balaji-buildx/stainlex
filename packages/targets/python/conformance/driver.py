"""The Python conformance driver (F20, D69): runs one scenario's calls through the fixture's SDK.

Usage: python driver.py <input.json> <report.json>

- The fixture root is two folders above this file; the SDK's package is the one package under
  `<root>/sdk/src`, imported from there, so the SDK is never installed.
- The name map is `<root>/conformance/name-map.json`.
- Before the SDK is imported, httpx's transport is guarded: every origin is recorded once, a host
  ending in the fixture suffix is sent to the scripted server, and any other is refused.
- The report is written to the second argument, and the process exits 0: a call's error is an
  outcome, not a driver failure.
"""

from __future__ import annotations

import os
import sys
import json
import importlib
from typing import Any, Dict, List, Optional

import httpx

FIXTURE_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SDK_SOURCE = os.path.join(FIXTURE_ROOT, "sdk", "src")

# Neutral option names whose values are milliseconds in a scenario and seconds in the SDK.
MILLISECOND_OPTIONS = ("timeout",)

# Exception classes by neutral kind, nearest first: a subclass before its base.
ERROR_KIND_RULES = (("APITimeoutError", "timeout"), ("APIConnectionError", "connection"))

# The neutral key of each keyed status error class.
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
}


def record(origins: List[str], origin: str) -> None:
    if origin not in origins:
        origins.append(origin)


def install_transport_guard(server_origin: str, host_suffix: str, report: Dict[str, Any]) -> None:
    unguarded = httpx.HTTPTransport.handle_request
    server = httpx.URL(server_origin)

    def guarded(self: httpx.HTTPTransport, request: httpx.Request) -> httpx.Response:
        url = request.url
        origin = f"{url.scheme}://{url.netloc.decode('ascii')}"
        record(report["requestedOrigins"], origin)
        if not url.host.endswith(host_suffix):
            record(report["refusedOrigins"], origin)
            raise httpx.ConnectError(f"conformance: refused origin {origin}", request=request)
        request.url = url.copy_with(scheme=server.scheme, host=server.host, port=server.port)
        return unguarded(self, request)

    httpx.HTTPTransport.handle_request = guarded  # type: ignore[method-assign]


def import_sdk() -> Any:
    packages = sorted(
        name for name in os.listdir(SDK_SOURCE) if os.path.isfile(os.path.join(SDK_SOURCE, name, "__init__.py"))
    )
    if len(packages) != 1:
        raise RuntimeError(f"expected one package under {SDK_SOURCE}, found {packages}")
    sys.path.insert(0, SDK_SOURCE)
    return importlib.import_module(packages[0])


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
    error_class = next((ERROR_CLASS_KEYS[name] for name in class_names if name in ERROR_CLASS_KEYS), None)
    if error_class is None and kind == "client" and "APIError" in class_names:
        # An APIError with no status is a stream's error event (ruling ON-62).
        error_class = "api"
    return {
        "kind": kind,
        "className": type(error).__name__,
        "message": str(error),
        "status": status if isinstance(status, int) else None,
        "requestID": None,
        "errorClass": error_class,
    }


def to_json_value(value: Any) -> Any:
    if hasattr(value, "to_dict"):
        return value.to_dict()
    if isinstance(value, list):
        return [to_json_value(item) for item in value]
    return value


def run_call(client: Any, call: Dict[str, Any], name_map: Dict[str, Any], faults: List[str]) -> Dict[str, Any]:
    entry = next((method for method in name_map["methods"] if method["neutral"] == call["target"]), None)
    if entry is None:
        return {"missing": True}
    if call["mode"] != "await":
        faults.append(f"mode {call['mode']} is not run by the Python driver")
        return {}
    args = call.get("args", {})
    positional = [args[name] for name in entry["positionalArguments"]]
    keywords = map_options(call.get("requestOptions", {}), name_map["requestOptions"], faults)
    member: Any = client
    for name in entry["memberPath"]:
        member = getattr(member, name)
    try:
        return {"result": to_json_value(member(*positional, **keywords))}
    except Exception as error:
        return {"error": classify(error)}


def run_driver(input_path: str, report_path: str) -> None:
    with open(input_path, encoding="utf-8") as file:
        driver_input = json.load(file)
    with open(os.path.join(FIXTURE_ROOT, "conformance", "name-map.json"), encoding="utf-8") as file:
        name_map = json.load(file)
    report: Dict[str, Any] = {"outcomes": [], "requestedOrigins": [], "refusedOrigins": [], "faults": [], "logs": []}
    install_transport_guard(driver_input["serverOrigin"], driver_input["fixtureHostSuffix"], report)
    sdk = import_sdk()
    options = map_options(driver_input["clientOptions"], name_map["clientOptions"], report["faults"])
    client: Optional[Any] = None
    construction_error: Optional[Dict[str, Any]] = None
    try:
        client = sdk.Client(**options)
    except Exception as error:
        construction_error = classify(error)
    for call in driver_input["calls"]:
        if construction_error is not None:
            report["outcomes"].append({"error": construction_error})
        else:
            report["outcomes"].append(run_call(client, call, name_map, report["faults"]))
    with open(report_path, "w", encoding="utf-8") as file:
        json.dump(report, file)


if __name__ == "__main__":
    if len(sys.argv) != 3:
        raise SystemExit("usage: driver.py <input.json> <report.json>")
    run_driver(sys.argv[1], sys.argv[2])
