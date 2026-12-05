import os
import logging
from typing import Dict, Mapping, TypeVar, Iterable
from urllib.parse import unquote_plus

import httpx
from typing_extensions import override

from ._utils import is_dict

logger: logging.Logger = logging.getLogger("_stainlex_pkg")
httpx_logger: logging.Logger = logging.getLogger("httpx")

# The level each accepted value of the environment variable turns on.
_LEVELS = {"debug": logging.DEBUG, "info": logging.INFO}

REDACTED = "***"

_NameT = TypeVar("_NameT")

# The header names whose values are credentials (lower case): these always, and the ones the SDK registers.
REDACTED_HEADER_NAMES = {"authorization", "proxy-authorization", "cookie", "set-cookie"}

# The query parameters whose values are credentials, as the SDK spells them.
REDACTED_QUERY_NAMES: set[str] = set()


def register_credential_names(*, headers: Iterable[str] = (), queries: Iterable[str] = ()) -> None:
    """Adds the header and query names an SDK sends credentials in, so no log line shows their values."""
    REDACTED_HEADER_NAMES.update(name.lower() for name in headers)
    REDACTED_QUERY_NAMES.update(queries)


def _redact_headers(headers: Mapping[_NameT, object]) -> Dict[_NameT, object]:
    return {name: REDACTED if str(name).lower() in REDACTED_HEADER_NAMES else value for name, value in headers.items()}


def _redact_params(params: Mapping[_NameT, object]) -> Dict[_NameT, object]:
    return {name: REDACTED if name in REDACTED_QUERY_NAMES else value for name, value in params.items()}


def _redact_url(url: httpx.URL) -> httpx.URL:
    parts: list[str] = []
    for part in url.query.decode("ascii").split("&"):
        name, equals, _ = part.partition("=")
        parts.append(f"{name}={REDACTED}" if equals and unquote_plus(name) in REDACTED_QUERY_NAMES else part)
    return url.copy_with(query="&".join(parts).encode("ascii")) if url.query else url


def _redact_argument(argument: object) -> object:
    if isinstance(argument, httpx.URL):
        return _redact_url(argument)
    if isinstance(argument, httpx.Headers):
        return _redact_headers(dict(argument.multi_items()))
    return argument


class SensitiveValuesFilter(logging.Filter):
    """Redacts the credentials a log record holds: the `headers` and `params` of the request options
    line, the URLs and the response headers the other lines are given."""

    @override
    def filter(self, record: logging.LogRecord) -> bool:
        args = record.args
        if isinstance(args, Mapping):
            headers = args.get("headers")
            params = args.get("params")
            record.args = {
                **args,
                **({"headers": _redact_headers(headers)} if is_dict(headers) else {}),
                **({"params": _redact_params(params)} if is_dict(params) else {}),
            }
        elif isinstance(args, tuple):
            record.args = tuple(_redact_argument(argument) for argument in args)
        return True


redaction_filter = SensitiveValuesFilter()


def _basic_config() -> None:
    # A line reads like: [2023-10-05 14:12:26 - _stainlex_pkg._base_client:818 - DEBUG] HTTP Request: GET ...
    logging.basicConfig(
        format="[%(asctime)s - %(name)s:%(lineno)d - %(levelname)s] %(message)s",
        datefmt="%Y-%m-%d %H:%M:%S",
    )


def setup_logging() -> None:
    # httpx logs the request line itself, with the URL, so its records are redacted too.
    httpx_logger.addFilter(redaction_filter)
    level = _LEVELS.get(os.environ.get("STAINLEX_ENV_PREFIX_LOG") or "")
    if level is None:
        return

    _basic_config()
    logger.setLevel(level)
    httpx_logger.setLevel(level)
