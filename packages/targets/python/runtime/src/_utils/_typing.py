from __future__ import annotations

import sys
import typing
import typing_extensions
from typing import Any, TypeVar, Iterable, cast
from collections import abc as _c_abc
from typing_extensions import (
    TypeIs,
    Required,
    Annotated,
    get_args,
    get_origin,
)

from ._utils import lru_cache
from .._types import InheritsGeneric
from ._compat import is_union as _is_union

# What `typing`, `typing_extensions` and `collections.abc` each call a sequence.
_SEQUENCE_ORIGINS = (typing_extensions.Sequence, typing.Sequence, _c_abc.Sequence)

# `TypeAliasType` from `typing_extensions`, and from `typing` itself on Python 3.12 and later.
_TYPE_ALIAS_TYPES: tuple[type[typing_extensions.TypeAliasType], ...] = (typing_extensions.TypeAliasType,)
if sys.version_info >= (3, 12):
    _TYPE_ALIAS_TYPES = (*_TYPE_ALIAS_TYPES, typing.TypeAliasType)


def _origin_or_self(typ: type) -> Any:
    return get_origin(typ) or typ


def is_annotated_type(typ: type) -> bool:
    return get_origin(typ) == Annotated


def is_list_type(typ: type) -> bool:
    return _origin_or_self(typ) == list


def is_sequence_type(typ: type) -> bool:
    origin = _origin_or_self(typ)
    return any(origin == sequence for sequence in _SEQUENCE_ORIGINS)


def is_iterable_type(typ: type) -> bool:
    """Whether the type is `typing.Iterable[T]` or `collections.abc.Iterable[T]`."""
    origin = _origin_or_self(typ)
    return origin == Iterable or origin == _c_abc.Iterable


def is_union_type(typ: type) -> bool:
    return _is_union(get_origin(typ))


def is_required_type(typ: type) -> bool:
    return get_origin(typ) == Required


def is_typevar(typ: type) -> bool:
    # A type checker believes no `type` is a `TypeVar`, hence the ignore.
    return type(typ) == TypeVar  # type: ignore


def is_type_alias_type(tp: Any, /) -> TypeIs[typing_extensions.TypeAliasType]:
    """Whether the argument is a `TypeAliasType`: a `type X = ...` statement, or one built by hand.

    ```python
    type Int = int
    is_type_alias_type(Int)
    # > True
    Str = TypeAliasType("Str", str)
    is_type_alias_type(Str)
    # > True
    ```
    """
    return isinstance(tp, _TYPE_ALIAS_TYPES)


@lru_cache(maxsize=8096)
def strip_annotated_type(typ: type) -> type:
    """`T` from `Annotated[T, ...]`, `Required[T]` or any nesting of the two; otherwise the type itself."""
    while is_required_type(typ) or is_annotated_type(typ):
        typ = cast(type, get_args(typ)[0])
    return typ


def extract_type_arg(typ: type, index: int) -> type:
    args = get_args(typ)
    if index >= len(args) or index < -len(args):
        raise RuntimeError(f"Expected type {typ} to have a type argument at index {index} but it did not")
    return cast(type, args[index])


def _find_generic_base(cls: InheritsGeneric, generic_bases: tuple[type, ...]) -> Any:
    """The parameterised base of `cls` whose origin is one of `generic_bases`."""
    for base in cls.__orig_bases__:
        if base.__origin__ in generic_bases:
            return base
    raise RuntimeError(
        "Could not find the generic base class;\n"
        "This should never happen;\n"
        f"Does {cls} inherit from one of {generic_bases} ?"
    )


def extract_type_var_from_base(
    typ: type,
    *,
    generic_bases: tuple[type, ...],
    index: int,
    failure_message: str | None = None,
) -> type:
    """Resolve the type argument at `index` that `typ` gives one of `generic_bases`.

    `typ` may be a base itself (`Foo[bytes]` gives `bytes`), a concrete subclass
    (`class MyResponse(Foo[bytes])` gives `bytes`), or a generic subclass parameterised in turn
    (`MyResponse[bytes]`, where `class MyResponse(Foo[_T])`, gives `bytes`):

    ```py
    extract_type_var_from_base(MyResponse, generic_bases=(Foo,), index=0)  # -> bytes
    ```
    """
    cls = cast(object, _origin_or_self(typ))
    if cls in generic_bases:  # pyright: ignore[reportUnnecessaryContains]
        return extract_type_arg(typ, index)

    # `__orig_bases__` is missing from the typeshed stubs, as it is meant for internal use, but it is
    # the only record of the type arguments a subclass gave its generic base.
    if not isinstance(cls, InheritsGeneric):
        raise RuntimeError(failure_message or f"Could not resolve inner type variable at index {index} for {typ}")

    extracted = extract_type_arg(_find_generic_base(cls, generic_bases), index)
    # A type variable there means the subclass is generic itself, so the argument is the one `typ`
    # gives the subclass. Only the same position is supported: a subclass that reorders its type
    # variables is not resolved correctly.
    return extract_type_arg(typ, index) if is_typevar(extracted) else extracted
