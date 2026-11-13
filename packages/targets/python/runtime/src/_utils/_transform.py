from __future__ import annotations

import io
import base64
import pathlib
from typing import Any, Mapping, TypeVar, Iterable, cast
from datetime import date, datetime
from typing_extensions import Literal, get_args, override, get_type_hints as _get_type_hints

import anyio
import pydantic

from ._utils import (
    is_list,
    is_given,
    lru_cache,
    is_mapping,
    is_iterable,
    is_sequence,
)
from .._files import is_base64_file_input
from ._compat import get_origin, is_typeddict
from ._typing import (
    is_list_type,
    is_union_type,
    extract_type_arg,
    is_iterable_type,
    is_required_type,
    is_sequence_type,
    is_annotated_type,
    strip_annotated_type,
)

_T = TypeVar("_T")

PropertyFormat = Literal["iso8601", "base64", "custom"]

# What `_shape_of` finds the data and its type to be, which decides how the data is walked.
_Shape = Literal["typeddict", "dict", "list", "union", "model", "leaf"]


class PropertyInfo:
    """How a field goes out on the wire, attached to its type with `Annotated`.

    `alias` is the field's wire name, `format` (with `format_template` for `custom`) how its value is
    written, and `discriminator` the field that tells a union's members apart:

    class MyParams(TypedDict):
        account_holder_name: Annotated[str, PropertyInfo(alias='accountHolderName')]

    Here `{'account_holder_name': 'Robert'}` is sent as `{'accountHolderName': 'Robert'}`.
    """

    alias: str | None
    format: PropertyFormat | None
    format_template: str | None
    discriminator: str | None

    def __init__(
        self,
        *,
        alias: str | None = None,
        format: PropertyFormat | None = None,
        format_template: str | None = None,
        discriminator: str | None = None,
    ) -> None:
        self.alias = alias
        self.format = format
        self.format_template = format_template
        self.discriminator = discriminator

    @override
    def __repr__(self) -> str:
        return f"{self.__class__.__name__}(alias='{self.alias}', format={self.format}, format_template='{self.format_template}', discriminator='{self.discriminator}')"


def maybe_transform(
    data: object,
    expected_type: object,
) -> Any | None:
    """`transform()`, letting `None` through unchanged."""
    return None if data is None else transform(data, expected_type)


def transform(
    data: _T,
    expected_type: object,
) -> _T:
    """Rewrite request data to its wire form, as the annotations of `expected_type` describe.

    Keys are renamed to their `PropertyInfo` alias, dates are formatted and file inputs are base64
    encoded, at any depth:

    ```py
    class Params(TypedDict, total=False):
        card_id: Required[Annotated[str, PropertyInfo(alias="cardID")]]


    transformed = transform({"card_id": "<my card ID>"}, Params)
    # {'cardID': '<my card ID>'}
    ```

    Keys and values with no annotation are kept as they are. The static type does not change, though
    the data does.
    """
    return cast(_T, _transform_recursive(data, annotation=cast(type, expected_type)))


async def async_maybe_transform(
    data: object,
    expected_type: object,
) -> Any | None:
    """`async_transform()`, letting `None` through unchanged."""
    return None if data is None else await async_transform(data, expected_type)


async def async_transform(
    data: _T,
    expected_type: object,
) -> _T:
    """`transform()`, reading any file from disk without blocking the event loop."""
    return cast(_T, await _async_transform_recursive(data, annotation=cast(type, expected_type)))


@lru_cache(maxsize=8096)
def _get_annotated_type(type_: type) -> type | None:
    """The `Annotated[...]` form of the type, looking through `Required[...]`; `None` if it has none."""
    if is_required_type(type_):
        type_ = get_args(type_)[0]
    return type_ if is_annotated_type(type_) else None


def _property_infos(type_: type) -> Iterable[PropertyInfo]:
    """The `PropertyInfo` entries in the type's `Annotated` metadata."""
    annotated_type = _get_annotated_type(type_)
    if annotated_type is None:
        return ()
    return [entry for entry in get_args(annotated_type)[1:] if isinstance(entry, PropertyInfo)]


def _maybe_transform_key(key: str, type_: type) -> str:
    """The key's wire name: the first `PropertyInfo` alias on its type, else the key itself."""
    return next((info.alias for info in _property_infos(type_) if info.alias is not None), key)


def _format_of(annotation: type) -> PropertyInfo | None:
    """The first `PropertyInfo` on the annotation that names a format."""
    return next((info for info in _property_infos(annotation) if info.format is not None), None)


def _is_list_like(type_: type, data: object) -> bool:
    """Whether the data is a list, sequence or iterable that its type expects to be one."""
    if isinstance(data, str):
        return is_list_type(type_) and is_list(data)
    return (
        (is_list_type(type_) and is_list(data))
        or (is_iterable_type(type_) and is_iterable(data))
        or (is_sequence_type(type_) and is_sequence(data))
    )


def _shape_of(data: object, stripped_type: type) -> _Shape:
    origin = get_origin(stripped_type) or stripped_type
    if is_typeddict(stripped_type) and is_mapping(data):
        return "typeddict"
    if origin == dict and is_mapping(data):
        return "dict"
    if _is_list_like(stripped_type, data):
        return "list"
    if is_union_type(stripped_type):
        return "union"
    if isinstance(data, pydantic.BaseModel):
        return "model"
    return "leaf"


def _untransformed_items(data: Iterable[object], stripped_type: type) -> object | None:
    """The list as it goes out when its items need no transform; `None` when they do.

    A dict is iterable, but over its keys, so it is never walked as a list and goes out as it is.
    Items typed `int` or `float` have nothing to rename or format; they only become a `list`, which
    JSON can encode.
    """
    if isinstance(data, dict):
        return cast(object, data)
    item_type = extract_type_arg(stripped_type, 0)
    if item_type != float and item_type != int:
        return None
    return data if is_list(data) else list(data)


def _dump_model(data: pydantic.BaseModel) -> object:
    from .._compat import model_dump

    return model_dump(data, exclude_unset=True, mode="json")


def _format_date(data: object, info: PropertyInfo) -> object | None:
    """A date or datetime in the requested text form; `None` when the format does not apply."""
    if not isinstance(data, (date, datetime)):
        return None
    if info.format == "iso8601":
        return data.isoformat()
    if info.format == "custom" and info.format_template is not None:
        return data.strftime(info.format_template)
    return None


def _encode_base64(binary: object, data: object) -> str:
    if isinstance(binary, str):
        binary = binary.encode()
    if not isinstance(binary, bytes):
        raise RuntimeError(f"Could not read bytes from {data}; Received {type(binary)}")
    return base64.b64encode(binary).decode("ascii")


def _format_data(data: object, info: PropertyInfo) -> object:
    formatted = _format_date(data, info)
    if formatted is not None:
        return formatted
    if info.format != "base64" or not is_base64_file_input(data):
        return data
    if isinstance(data, pathlib.Path):
        return _encode_base64(data.read_bytes(), data)
    return _encode_base64(data.read() if isinstance(data, io.IOBase) else None, data)


async def _async_format_data(data: object, info: PropertyInfo) -> object:
    if info.format == "base64" and isinstance(data, pathlib.Path):
        return _encode_base64(await anyio.Path(data).read_bytes(), data)
    return _format_data(data, info)


def _transform_leaf(data: object, annotation: type) -> object:
    info = _format_of(annotation)
    return data if info is None else _format_data(data, info)


def _transform_recursive(
    data: object,
    *,
    annotation: type,
    inner_type: type | None = None,
) -> object:
    """Transform the data against its expected type.

    Args:
        annotation: The type annotation given to this piece of data, possibly wrapped in
            `Required[T]` or `Annotated[T, ...]`. Its `PropertyInfo` format applies to the data.

        inner_type: The type the data is walked as, when it differs from `annotation`. A list's items
            are walked as the list's item type but keep the list's annotation, so a format declared on
            the list applies to each item. Defaults to `annotation`.
    """
    stripped_type = strip_annotated_type(annotation if inner_type is None else inner_type)
    shape = _shape_of(data, stripped_type)
    if shape == "typeddict":
        return _transform_typeddict(cast(Mapping[str, object], data), stripped_type)
    if shape == "dict":
        items_type = get_args(stripped_type)[1]
        return {key: _transform_recursive(value, annotation=items_type) for key, value in cast(Mapping[str, object], data).items()}
    if shape == "list":
        items = cast(Iterable[object], data)
        untransformed = _untransformed_items(items, stripped_type)
        if untransformed is not None:
            return untransformed
        item_type = extract_type_arg(stripped_type, 0)
        return [_transform_recursive(item, annotation=annotation, inner_type=item_type) for item in items]
    if shape == "union":
        # Every member is applied in turn, so a key any member renames is renamed.
        for member in get_args(stripped_type):
            data = _transform_recursive(data, annotation=annotation, inner_type=member)
        return data
    if shape == "model":
        return _dump_model(cast(pydantic.BaseModel, data))
    return _transform_leaf(data, annotation)


async def _async_transform_recursive(
    data: object,
    *,
    annotation: type,
    inner_type: type | None = None,
) -> object:
    """`_transform_recursive()`, reading a file to base64 encode without blocking."""
    stripped_type = strip_annotated_type(annotation if inner_type is None else inner_type)
    shape = _shape_of(data, stripped_type)
    if shape == "typeddict":
        return await _async_transform_typeddict(cast(Mapping[str, object], data), stripped_type)
    if shape == "dict":
        items_type = get_args(stripped_type)[1]
        return {
            key: await _async_transform_recursive(value, annotation=items_type)
            for key, value in cast(Mapping[str, object], data).items()
        }
    if shape == "list":
        items = cast(Iterable[object], data)
        untransformed = _untransformed_items(items, stripped_type)
        if untransformed is not None:
            return untransformed
        item_type = extract_type_arg(stripped_type, 0)
        return [await _async_transform_recursive(item, annotation=annotation, inner_type=item_type) for item in items]
    if shape == "union":
        for member in get_args(stripped_type):
            data = await _async_transform_recursive(data, annotation=annotation, inner_type=member)
        return data
    if shape == "model":
        return _dump_model(cast(pydantic.BaseModel, data))
    info = _format_of(annotation)
    return data if info is None else await _async_format_data(data, info)


def _transform_typeddict(
    data: Mapping[str, object],
    expected_type: type,
) -> Mapping[str, object]:
    annotations = get_type_hints(expected_type, include_extras=True)
    result: dict[str, object] = {}
    for key, value in data.items():
        # A value left out is dropped here; the request would strip it anyway.
        if not is_given(value):
            continue
        type_ = annotations.get(key)
        if type_ is None:
            result[key] = value
        else:
            result[_maybe_transform_key(key, type_)] = _transform_recursive(value, annotation=type_)
    return result


async def _async_transform_typeddict(
    data: Mapping[str, object],
    expected_type: type,
) -> Mapping[str, object]:
    annotations = get_type_hints(expected_type, include_extras=True)
    result: dict[str, object] = {}
    for key, value in data.items():
        if not is_given(value):
            continue
        type_ = annotations.get(key)
        if type_ is None:
            result[key] = value
        else:
            result[_maybe_transform_key(key, type_)] = await _async_transform_recursive(value, annotation=type_)
    return result


@lru_cache(maxsize=8096)
def get_type_hints(
    obj: Any,
    globalns: dict[str, Any] | None = None,
    localns: Mapping[str, Any] | None = None,
    include_extras: bool = False,
) -> dict[str, Any]:
    return _get_type_hints(obj, globalns=globalns, localns=localns, include_extras=include_extras)
