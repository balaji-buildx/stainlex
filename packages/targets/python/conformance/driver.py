"""The Python conformance driver (F20, D69; M5 task 424): runs one scenario's calls through the fixture's SDK.

Usage: python driver.py <sync|async> <input.json> <report.json>

- The fixture's SDK is installed into the venv this script runs on (the prepare commands); its import
  name is the one package under `<root>/sdk/src`, where the fixture root is two folders above this file.
- The name map is `<root>/conformance/name-map.json`. A call's target is walked by its member path,
  and every argument is passed by keyword: the scenario's wire name, renamed by `argumentNames`.
- The `sync` variant builds `Client` (`driver_sync.py`); the `async` variant builds `AsyncClient` and
  runs every call under one `asyncio` loop (`driver_async.py`). `driver_support.py` holds what both share.
- Before the SDK is imported, httpx's sync and async transports are guarded: every origin is recorded
  once, a host ending in the fixture suffix is sent to the scripted server, and any other is refused.
- The neutral client option `log_level` is no constructor option in Python: it sets the level of the
  SDK's logger and httpx's, as `<PREFIX>_LOG` does for `debug` and `info`, the two values it accepts
  (`O _utils/_logs.py:17-25@b90fe1f`); any other value is a fault.
- The neutral request option `max_retries` is no method keyword in Python: the call runs on
  `client.with_options(max_retries=...)`, as the README's per-request form does
  (`O README.md:167@b90fe1f`, `O _client.py:437@b90fe1f`).
- Before the first call the client's platform headers are computed once (`O _base_client.py:711@b90fe1f`,
  cached by `platform_headers` at `:2058-2059`): `platform.system()` takes about 190 ms on Windows, a
  one-off cost of the process, which would otherwise land inside a scenario's first call and its
  `abortAfterMs` window.
- A file argument of a method's `contentArgument` (a body sent raw, typed `FileContent`) is passed as its
  content alone, since `FileContent` takes no `(name, content)` tuple (`O _types.py:60-77@b90fe1f`).
- The report is written to the last argument, and the process exits 0: a call's error is an outcome,
  not a driver failure.
"""

from __future__ import annotations

import os
import sys
import json
import time
import asyncio
import logging
import importlib
from typing import Any, Dict, List, Optional

# The sibling modules are imported from this file's folder, however the script is loaded, and leave
# no `__pycache__` beside the driver.
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import driver_sync  # noqa: E402
import driver_async  # noqa: E402
from driver_support import (  # noqa: E402
    DriverFault,
    PreparedCall,
    classify,
    map_options,
    sign_webhook,
    open_argument,
    install_transport_guard,
)

__all__ = ["classify", "run_driver"]

FIXTURE_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SDK_SOURCE = os.path.join(FIXTURE_ROOT, "sdk", "src")

RUN_VARIANTS = ("sync", "async")

# The modes this driver runs, by the text of the harness's `CallMode`.
MODE_NAMES = ("await", "iterateAll", "pages", "withResponse", "concurrent", "abortAfterMs", "consumeStream", "downloadToFile")

# The modes that need the request options argument, which a webhook-unwrap method does not take.
REQUEST_MODES = ("abortAfterMs", "downloadToFile", "withResponse")

# The neutral client option that sets the log level, and the level of each value `<PREFIX>_LOG` accepts.
LOG_LEVEL_OPTION = "log_level"
LOG_LEVELS = {"debug": logging.DEBUG, "info": logging.INFO}

# The client's verb helpers, which a target names when the name map has no method of that name (F18
# contract 3), and the base client's `RequestOptions` key of each neutral request option they take.
VERB_HELPERS = ("get", "post", "put", "patch", "delete")
VERB_OPTION_NAMES = [
    {"neutral": "headers", "target": "headers"},
    {"neutral": "query", "target": "params"},
    {"neutral": "timeout", "target": "timeout"},
    {"neutral": "body", "target": "extra_json"},
]

# The neutral request options a call takes through `client.with_options(...)`, not as a keyword.
CLIENT_COPY_OPTIONS = ("max_retries",)


class RecordingHandler(logging.Handler):
    """Records each log line as its level, then its message as printed."""

    def __init__(self, lines: List[str]) -> None:
        super().__init__(logging.DEBUG)
        self.lines = lines

    def emit(self, record: logging.LogRecord) -> None:
        self.lines.append(f"{record.levelname.lower()} {record.getMessage()}")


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


def check_mode(call: Dict[str, Any]) -> None:
    mode = call["mode"]
    if mode not in MODE_NAMES:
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


def map_request_options(options: Dict[str, Any], pairs: List[Dict[str, str]]) -> Dict[str, Any]:
    faults: List[str] = []
    mapped = map_options(options, pairs, faults)
    if faults:
        raise DriverFault("; ".join(f"request {fault}" for fault in faults))
    return mapped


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
    request_options = dict(call.get("requestOptions", {}))
    copy_options = {name: request_options.pop(name) for name in CLIENT_COPY_OPTIONS if name in request_options}
    options = map_request_options(request_options, context["name_map"]["requestOptions"])
    caller = client.with_options(**copy_options) if copy_options else client
    try:
        walk(caller, entry["memberPath"], None)
    except AttributeError as error:
        raise DriverFault(f"the SDK has no method {'.'.join(entry['memberPath'])}: {error}") from error

    def start(wrapper: Optional[str]) -> Any:
        opened = {name: open_argument(value, name == entry["contentArgument"]) for name, value in keywords.items()}
        return walk(caller, entry["memberPath"], wrapper)(**opened, **options)

    return PreparedCall(call, start, context["run_directory"])


def prepare_verb(client: Any, call: Dict[str, Any], context: Dict[str, Any]) -> PreparedCall:
    verb = call["target"]
    args = call.get("args", {})
    if not isinstance(args.get("path"), str):
        raise DriverFault(f"target '{verb}' needs a text args.path")
    if verb == "get" and "body" in args:
        raise DriverFault("target 'get' takes no body")
    options = map_request_options(call.get("requestOptions", {}), VERB_OPTION_NAMES)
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


def run_sync(client: Any, calls: List[Dict[str, Any]], context: Dict[str, Any], report: Dict[str, Any]) -> None:
    for index, call in enumerate(calls):
        try:
            if "waitMs" in call:
                time.sleep(call["waitMs"] / 1000)
            prepared = prepare_call(client, call, context)
            report["outcomes"].append({"missing": True} if prepared is None else driver_sync.run_mode(prepared, client))
        except DriverFault as fault:
            report["faults"].append(f"call {index}: {fault}")
            report["outcomes"].append({})


async def run_async(client: Any, calls: List[Dict[str, Any]], context: Dict[str, Any], report: Dict[str, Any]) -> None:
    for index, call in enumerate(calls):
        try:
            if "waitMs" in call:
                await asyncio.sleep(call["waitMs"] / 1000)
            prepared = prepare_call(client, call, context)
            report["outcomes"].append({"missing": True} if prepared is None else await driver_async.run_mode(prepared))
        except DriverFault as fault:
            report["faults"].append(f"call {index}: {fault}")
            report["outcomes"].append({})


def run_calls(sdk: Any, variant: str, options: Dict[str, Any], calls: List[Dict[str, Any]], context: Dict[str, Any]) -> None:
    report = context["report"]
    try:
        client = (sdk.AsyncClient if variant == "async" else sdk.Client)(**options)
    except Exception as error:
        report["outcomes"] = [{"error": classify(error)} for _ in calls]
        return
    client.platform_headers()
    if variant == "async":
        asyncio.run(run_async(client, calls, context, report))
    else:
        run_sync(client, calls, context, report)


def read_log_level(client_options: Dict[str, Any], faults: List[str]) -> Optional[int]:
    """Takes `log_level` out of the client options, and gives its logging level."""
    log_level = client_options.pop(LOG_LEVEL_OPTION, None)
    if log_level is None:
        return None
    if log_level not in LOG_LEVELS:
        faults.append(f"unknown log_level {log_level}")
    return LOG_LEVELS.get(log_level)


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
    level = read_log_level(client_options, report["faults"])
    options = map_options(client_options, name_map["clientOptions"], report["faults"])
    if report["faults"]:
        report["outcomes"] = [{} for _ in calls]
    else:
        capture_logs(package_name, level, report["logs"] if driver_input.get("captureLogs") else None)
        context = {"name_map": name_map, "run_directory": os.path.dirname(input_path), "report": report}
        run_calls(importlib.import_module(package_name), variant, options, calls, context)
    with open(report_path, "w", encoding="utf-8") as file:
        json.dump(report, file)


if __name__ == "__main__":
    if len(sys.argv) != 4 or sys.argv[1] not in RUN_VARIANTS:
        raise SystemExit("usage: driver.py <sync|async> <input.json> <report.json>")
    run_driver(sys.argv[1], sys.argv[2], sys.argv[3])
