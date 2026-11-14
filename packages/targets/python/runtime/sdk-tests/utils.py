from __future__ import annotations

import os
import inspect
import contextlib
from typing import Any, TypeVar, Iterator, Sequence, cast
from datetime import date, datetime
from typing_extensions import Literal, get_args, get_origin

from _stainlex_pkg._types import Omit, NoneType
from _stainlex_pkg._utils import (
    is_dict,
    is_list,
    is_list_type,
    is_union_type,
    extract_type_arg,
    is_sequence_type,
    is_annotated_type,
    is_type_alias_type,
)
from _stainlex_pkg._compat import PYDANTIC_V1, field_outer_type, get_model_fields
from _stainlex_pkg._models import BaseModel

BaseModelT = TypeVar("BaseModelT", bound=BaseModel)

_SCALAR_TYPES: tuple[type[object], ...] = (str, int, bool, float, bytes, datetime, date)


def assert_matches_model(model: type[BaseModelT], value: BaseModelT, *, path: list[str]) -> bool:
    for name, field in get_model_fields(model).items():
        # Pydantic v1 records nullability on the field rather than in its annotation.
        allow_none = bool(getattr(field, "allow_none", False)) if PYDANTIC_V1 else False
        assert_matches_type(field_outer_type(field), getattr(value, name), path=[*path, name], allow_none=allow_none)
    return True


def assert_matches_type(type_: Any, value: object, *, path: list[str], allow_none: bool = False) -> None:
    """Asserts that `value` is an instance of the annotation `type_`; `path` names it in a failure."""
    if is_type_alias_type(type_):
        type_ = type_.__value__
    if is_annotated_type(type_):
        type_ = extract_type_arg(type_, 0)
    if allow_none and value is None:
        return
    if type_ is None or type_ is NoneType:
        assert value is None, path
        return

    origin = get_origin(type_) or type_
    if is_list_type(type_) or is_sequence_type(type_):
        assert is_list(value) if is_list_type(type_) else isinstance(value, Sequence), path
        for index, entry in enumerate(cast(Sequence[object], value)):
            assert_matches_type(get_args(type_)[0], entry, path=[*path, str(index)])
    elif origin in _SCALAR_TYPES:
        # A bool is an int in Python, so an int is matched exactly.
        assert isinstance(value, origin) and not (origin is int and isinstance(value, bool)), path
    elif origin is object:
        return
    elif origin is Literal:
        assert value in get_args(type_), path
    elif origin is dict:
        assert is_dict(value), path
        key_type, item_type = get_args(type_)
        for key, item in value.items():
            assert_matches_type(key_type, key, path=[*path, "<dict key>"])
            assert_matches_type(item_type, item, path=[*path, str(key)])
    elif is_union_type(type_):
        _assert_matches_union(type_, value, path=path)
    elif inspect.isclass(origin) and issubclass(origin, BaseModel):
        assert isinstance(value, origin), path
        assert_matches_model(origin, cast(Any, value), path=path)
    else:
        raise AssertionError(f"Unhandled type {type_} at {path}")


def _assert_matches_union(type_: Any, value: object, *, path: list[str]) -> None:
    for index, variant in enumerate(get_args(type_)):
        try:
            assert_matches_type(variant, value, path=[*path, f"variant {index}"])
            return
        except AssertionError:
            continue
    raise AssertionError(f"{value!r} matched no variant of {type_} at {path}")


@contextlib.contextmanager
def update_env(**new_env: str | Omit) -> Iterator[None]:
    """Sets (or, with `Omit`, removes) environment variables for the block, then restores them all."""
    old = os.environ.copy()
    try:
        for name, value in new_env.items():
            if isinstance(value, Omit):
                os.environ.pop(name, None)
            else:
                os.environ[name] = value
        yield None
    finally:
        os.environ.clear()
        os.environ.update(old)
