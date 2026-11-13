from __future__ import annotations

import re
from typing import (
    Any,
    Mapping,
    Callable,
)
from urllib.parse import quote

# A `{name}` placeholder.
_PLACEHOLDER_RE = re.compile(r"\{(\w+)\}")

# A `.` or `..` segment, with each dot written plainly or percent-encoded.
_DOT_SEGMENT_RE = re.compile(r"^(?:\.|%2[eE]){1,2}$")

# The characters each part of a URI may hold unencoded besides letters, digits and `-._~`, which
# `quote` never encodes (RFC 3986 §3.3 to §3.5). A path segment may not hold `/`; a query value may not
# hold `&` or `=`, which would split it.
_PATH_SAFE = "!$&'()*+,;=:@"
_QUERY_SAFE = "!$'()*+,;:@/?"
_FRAGMENT_SAFE = "!$&'()*+,;=:@/?"


def _quote_path_segment_part(value: str) -> str:
    """Percent-encode `value` for a URI path segment (RFC 3986 §3.3)."""
    return quote(value, safe=_PATH_SAFE)


def _quote_query_part(value: str) -> str:
    """Percent-encode `value` for a URI query (RFC 3986 §3.4), `&` and `=` included."""
    return quote(value, safe=_QUERY_SAFE)


def _quote_fragment_part(value: str) -> str:
    """Percent-encode `value` for a URI fragment (RFC 3986 §3.5)."""
    return quote(value, safe=_FRAGMENT_SAFE)


def _render_value(value: Any, quoter: Callable[[str], str]) -> str:
    """`None` as `null`, a boolean as `true` or `false`, anything else as its text, encoded."""
    if value is None:
        return "null"
    if isinstance(value, bool):
        return "true" if value else "false"
    return quoter(str(value))


def _interpolate(
    template: str,
    values: Mapping[str, Any],
    quoter: Callable[[str], str],
) -> str:
    """Fill each `{name}` placeholder in `template` from `values`, encoded with `quoter`.

    Raises:
        KeyError: If a placeholder is not found in `values`.
    """

    def replace(found: re.Match[str]) -> str:
        name = found.group(1)
        if name not in values:
            raise KeyError(f"a value for placeholder {{{name}}} was not provided")
        return _render_value(values[name], quoter)

    return _PLACEHOLDER_RE.sub(replace, template)


def path_template(template: str, /, **kwargs: Any) -> str:
    """Interpolate {name} placeholders in `template` from keyword arguments.

    Args:
        template: The template string containing {name} placeholders.
        **kwargs: Keyword arguments to interpolate into the template.

    Returns:
        The template with placeholders interpolated and percent-encoded.

        Each value is encoded for the part of the URI it lands in: the path, where `/` is
        encoded; the query after `?`, where `&` and `=` are encoded; or the fragment after `#`.

    Raises:
        KeyError: If a placeholder is not found in `kwargs`.
        ValueError: If resulting path contains /./ or /../ segments (including percent-encoded dot-segments).
    """
    path_part, has_fragment, fragment_part = template.partition("#")
    path_part, has_query, query_part = path_part.partition("?")

    path = _interpolate(path_part, kwargs, _quote_path_segment_part)

    # Checked on the filled-in path, so a dot-segment built from adjacent placeholders, or from a
    # placeholder and the template's own text, is refused too. Encoded dots are refused because a
    # server or proxy may decode them before normalising the path.
    for segment in path.split("/"):
        if _DOT_SEGMENT_RE.match(segment):
            raise ValueError(f"Constructed path {path!r} contains dot-segment {segment!r} which is not allowed")

    if has_query:
        path += "?" + _interpolate(query_part, kwargs, _quote_query_part)
    if has_fragment:
        path += "#" + _interpolate(fragment_part, kwargs, _quote_fragment_part)
    return path
