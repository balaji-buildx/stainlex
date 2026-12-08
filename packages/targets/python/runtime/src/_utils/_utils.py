from __future__ import annotations

import os
import re
import inspect
import functools
from typing import (
    Any,
    Tuple,
    Mapping,
    TypeVar,
    Callable,
    Iterable,
    Sequence,
    cast,
    overload,
)
from pathlib import Path
from datetime import date, datetime
from typing_extensions import TypeGuard, get_args

import sniffio

from .._types import Omit, NotGiven, FileTypes, ArrayFormat, HeadersLike

_T = TypeVar("_T")
_K = TypeVar("_K")
_V = TypeVar("_V")
_TupleT = TypeVar("_TupleT", bound=Tuple[object, ...])
_MappingT = TypeVar("_MappingT", bound=Mapping[str, object])
_SequenceT = TypeVar("_SequenceT", bound=Sequence[object])
CallableT = TypeVar("CallableT", bound=Callable[..., Any])

# The path segment that steps into every entry of a list.
_ARRAY_SEGMENT = "<array>"


def flatten(t: Iterable[Iterable[_T]]) -> list[_T]:
    return [item for inner in t for item in inner]


def extract_files(
    query: Mapping[str, object],
    *,
    paths: Sequence[Sequence[str]],
    array_format: ArrayFormat = "brackets",
) -> list[tuple[str, FileTypes]]:
    """Take the files out of `query` at each of `paths`, with the multipart field name of each.

    A path lists dict keys, with `<array>` stepping into every entry of a list, for example
    `['foo', 'files', '<array>', 'data']`. A path that leads nowhere yields nothing.

    Each `<array>` step adds to the field name what ``array_format`` says: ``foo[]`` for
    ``"brackets"``, ``foo[0]`` and ``foo[1]`` for ``"indices"``, and plain ``foo`` for ``"repeat"``
    and ``"comma"``.

    The files are removed from `query`, which is changed in place.
    """
    return flatten(_extract_items(query, path, 0, None, array_format) for path in paths)


def _array_suffix(array_format: ArrayFormat, array_index: int) -> str:
    """What an entry of a list adds to a field name."""
    if array_format == "indices":
        return f"[{array_index}]"
    if array_format == "brackets":
        return "[]"
    # A file cannot be joined with a comma, so `comma` repeats the bare name, as `repeat` does.
    if array_format in ("repeat", "comma"):
        return ""
    raise NotImplementedError(
        f"Unknown array_format value: {array_format}, choose from {', '.join(get_args(ArrayFormat))}"
    )


def _collect_files(obj: object, key: str, array_format: ArrayFormat) -> list[tuple[str, FileTypes]]:
    """The file or list of files found at the end of a path, checked to be file content."""
    from .._files import assert_is_file_content  # imported here: `_files` imports this module

    if not is_list(obj):
        assert_is_file_content(obj, key=key)
        return [(key, cast(FileTypes, obj))]

    found: list[tuple[str, FileTypes]] = []
    for array_index, entry in enumerate(obj):
        entry_key = key + _array_suffix(array_format, array_index) if key else _array_suffix(array_format, array_index)
        assert_is_file_content(entry, key=entry_key)
        found.append((entry_key, cast(FileTypes, entry)))
    return found


def _extract_items(
    obj: object,
    path: Sequence[str],
    index: int,
    flattened_key: str | None,
    array_format: ArrayFormat,
) -> list[tuple[str, FileTypes]]:
    if index == len(path):
        if not is_given(obj):
            return []
        assert flattened_key is not None
        return _collect_files(obj, flattened_key, array_format)

    segment = path[index]
    rest = path[index + 1 :]

    if is_dict(obj):
        if segment not in obj:
            # An optional field the caller left out. Required fields are not enforced here, as an API
            # may accept less than its spec says.
            return []
        # The file is taken out of the body once nothing but list steps remain below it.
        is_last_key = all(step == _ARRAY_SEGMENT for step in rest)
        item = obj.pop(segment) if is_last_key else obj[segment]
        key = segment if flattened_key is None else f"{flattened_key}[{segment}]"
        return _extract_items(item, path, index + 1, key, array_format)

    if is_list(obj) and segment == _ARRAY_SEGMENT:
        prefix = flattened_key or ""
        return flatten(
            _extract_items(entry, path, index + 1, prefix + _array_suffix(array_format, array_index), array_format)
            for array_index, entry in enumerate(obj)
        )

    # Anything else is not what the path describes, and holds no file.
    return []


def is_given(obj: _T | NotGiven | Omit) -> TypeGuard[_T]:
    return not isinstance(obj, (NotGiven, Omit))


# Narrowing helpers. A bare `isinstance(obj, dict)` narrows to `dict[Unknown, Unknown]`, which a strict
# type checker rejects; these narrow to `object` members instead. `is_*` narrows an unknown value;
# `is_*_t` narrows a known union to the matching member.


def is_tuple(obj: object) -> TypeGuard[tuple[object, ...]]:
    return isinstance(obj, tuple)


def is_tuple_t(obj: _TupleT | object) -> TypeGuard[_TupleT]:
    return isinstance(obj, tuple)


def is_sequence(obj: object) -> TypeGuard[Sequence[object]]:
    return isinstance(obj, Sequence)


def is_sequence_t(obj: _SequenceT | object) -> TypeGuard[_SequenceT]:
    return isinstance(obj, Sequence)


def is_mapping(obj: object) -> TypeGuard[Mapping[str, object]]:
    return isinstance(obj, Mapping)


def is_mapping_t(obj: _MappingT | object) -> TypeGuard[_MappingT]:
    return isinstance(obj, Mapping)


def is_dict(obj: object) -> TypeGuard[dict[object, object]]:
    return isinstance(obj, dict)


def is_list(obj: object) -> TypeGuard[list[object]]:
    return isinstance(obj, list)


def is_iterable(obj: object) -> TypeGuard[Iterable[object]]:
    return isinstance(obj, Iterable)


def human_join(seq: Sequence[str], *, delim: str = ", ", final: str = "or") -> str:
    """Join words as prose: `a`, `a or b`, `a, b or c`."""
    if len(seq) <= 1:
        return "".join(seq)
    if len(seq) == 2:
        return f"{seq[0]} {final} {seq[1]}"
    return f"{delim.join(seq[:-1])} {final} {seq[-1]}"


def quote(string: str) -> str:
    """The string between single quotes, with nothing inside it escaped."""
    return f"'{string}'"


def _describe_missing(variants: Sequence[Sequence[str]], given: set[str]) -> str:
    """The `TypeError` message for a call that satisfies none of the variants."""
    if len(variants) > 1:
        options = human_join(["(" + human_join([quote(arg) for arg in variant], final="and") + ")" for variant in variants])
        return f"Missing required arguments; Expected either {options} arguments to be given"

    assert len(variants) > 0
    # The order follows a set, so it may differ between runs.
    missing = list(set(variants[0]) - given)
    if len(missing) > 1:
        return f"Missing required arguments: {human_join([quote(arg) for arg in missing])}"
    return f"Missing required argument: {quote(missing[0])}"


def required_args(*variants: Sequence[str]) -> Callable[[CallableT], CallableT]:
    """Decorator that checks, at call time, that one of the given sets of arguments was passed.

    It gives an overloaded function the check a type checker makes. Here, either `a` or `b` must be
    passed:

    ```py
    @overload
    def foo(*, a: str) -> str: ...


    @overload
    def foo(*, b: bool) -> str: ...


    @required_args(["a"], ["b"])
    def foo(*, a: str | None = None, b: bool | None = None) -> str: ...
    ```
    """

    def inner(func: CallableT) -> CallableT:
        positional_kinds = {inspect.Parameter.POSITIONAL_ONLY, inspect.Parameter.POSITIONAL_OR_KEYWORD}
        positional = [
            name for name, parameter in inspect.signature(func).parameters.items() if parameter.kind in positional_kinds
        ]

        @functools.wraps(func)
        def wrapper(*args: object, **kwargs: object) -> object:
            if len(args) > len(positional):
                raise TypeError(f"{func.__name__}() takes {len(positional)} argument(s) but {len(args)} were given")
            given = {*positional[: len(args)], *kwargs}
            if not any(all(name in given for name in variant) for variant in variants):
                raise TypeError(_describe_missing(variants, given))
            return func(*args, **kwargs)

        return wrapper  # type: ignore

    return inner


@overload
def strip_not_given(obj: None) -> None: ...


@overload
def strip_not_given(obj: Mapping[_K, _V | NotGiven]) -> dict[_K, _V]: ...


@overload
def strip_not_given(obj: object) -> object: ...


def strip_not_given(obj: object | None) -> object:
    """A copy of the mapping without its `NotGiven` values; one level deep, anything else as it is."""
    if not is_mapping(obj):
        return obj
    return {key: value for key, value in obj.items() if not isinstance(value, NotGiven)}


def coerce_integer(val: str) -> int:
    return int(val, base=10)


def coerce_float(val: str) -> float:
    return float(val)


def coerce_boolean(val: str) -> bool:
    return val in ("true", "1", "on")


def maybe_coerce_integer(val: str | None) -> int | None:
    return None if val is None else coerce_integer(val)


def maybe_coerce_float(val: str | None) -> float | None:
    return None if val is None else coerce_float(val)


def maybe_coerce_boolean(val: str | None) -> bool | None:
    return None if val is None else coerce_boolean(val)


def removeprefix(string: str, prefix: str) -> str:
    """`str.removeprefix`, for Pythons that lack it."""
    return string[len(prefix) :] if string.startswith(prefix) else string


def removesuffix(string: str, suffix: str) -> str:
    """`str.removesuffix`, for Pythons that lack it."""
    return string[: -len(suffix)] if string.endswith(suffix) else string


def file_from_path(path: str) -> FileTypes:
    """The file at `path` as a (file name, contents) pair."""
    return (os.path.basename(path), Path(path).read_bytes())


def get_required_header(headers: HeadersLike, header: str) -> str:
    """The value of `header`, matched without regard to case; raises `ValueError` when it is absent."""
    wanted = header.lower()
    if is_mapping_t(headers):
        for name, value in headers.items():  # type: ignore
            if name.lower() == wanted and isinstance(value, str):
                return value

    # A headers object with only `get` is tried under the usual spellings, the last being each word
    # capitalised, as in `Stainless-Event-Id`.
    capitalised = re.sub(r"([^\w])(\w)", lambda found: found.group(1) + found.group(2).upper(), header.capitalize())
    for spelling in (header, wanted, header.upper(), capitalised):
        value = headers.get(spelling)
        if value:
            return value

    raise ValueError(f"Could not find {header} header")


def get_async_library() -> str:
    """The running async library's name, or `"false"` when none is running."""
    try:
        return sniffio.current_async_library()
    except Exception:
        return "false"


def lru_cache(*, maxsize: int | None = 128) -> Callable[[CallableT], CallableT]:
    """`functools.lru_cache`, typed so the wrapped function keeps its own signature."""
    cache = functools.lru_cache(maxsize=maxsize)  # noqa: TID251
    return cast(Any, cache)  # type: ignore[no-any-return]


def json_safe(data: object) -> object:
    """The data with every nested mapping, list and date made JSON-ready, as Pydantic v2's
    `model_dump(mode="json")` does for a model.
    """
    if is_mapping(data):
        return {json_safe(key): json_safe(value) for key, value in data.items()}
    if isinstance(data, (datetime, date)):
        return data.isoformat()
    if is_iterable(data) and not isinstance(data, (str, bytes, bytearray)):
        return [json_safe(item) for item in data]
    return data
