from __future__ import annotations

from typing import TYPE_CHECKING, Any, Union, Generic, TypeVar, Callable, cast, overload
from datetime import date, datetime
from typing_extensions import Self, Literal, TypedDict

import pydantic
from pydantic.fields import FieldInfo

from ._types import IncEx, StrBytesIntFloat

_T = TypeVar("_T")
_ModelT = TypeVar("_ModelT", bound=pydantic.BaseModel)

# One spelling for what Pydantic v1 and v2 name differently. Every helper here picks its branch from
# the installed major.

# Some helpers below share a name with a Pydantic method without overriding it.
# pyright: reportIncompatibleMethodOverride=false

PYDANTIC_V1 = pydantic.VERSION.startswith("1.")

if TYPE_CHECKING:

    def parse_date(value: date | StrBytesIntFloat) -> date:  # noqa: ARG001
        ...

    def parse_datetime(value: Union[datetime, StrBytesIntFloat]) -> datetime:  # noqa: ARG001
        ...

    def get_args(t: type[Any]) -> tuple[Any, ...]:  # noqa: ARG001
        ...

    def is_union(tp: type[Any] | None) -> bool:  # noqa: ARG001
        ...

    def get_origin(t: type[Any]) -> type[Any] | None:  # noqa: ARG001
        ...

    def is_literal_type(type_: type[Any]) -> bool:  # noqa: ARG001
        ...

    def is_typeddict(type_: type[Any]) -> bool:  # noqa: ARG001
        ...

elif PYDANTIC_V1:
    # Pydantic v1 ships these itself.
    from pydantic.typing import (
        get_args as get_args,
        is_union as is_union,
        get_origin as get_origin,
        is_typeddict as is_typeddict,
        is_literal_type as is_literal_type,
    )
    from pydantic.datetime_parse import parse_date as parse_date, parse_datetime as parse_datetime
else:
    # Pydantic v2 dropped them, so the SDK's own versions stand in.
    from ._utils import (
        get_args as get_args,
        is_union as is_union,
        get_origin as get_origin,
        parse_date as parse_date,
        is_typeddict as is_typeddict,
        parse_datetime as parse_datetime,
        is_literal_type as is_literal_type,
    )


# Model configuration is a `ConfigDict` in v2; v1 has no counterpart.
if TYPE_CHECKING:
    from pydantic import ConfigDict as ConfigDict
elif PYDANTIC_V1:
    ConfigDict = None
else:
    from pydantic import ConfigDict as ConfigDict


def parse_obj(model: type[_ModelT], value: object) -> _ModelT:
    if not PYDANTIC_V1:
        return model.model_validate(value)
    return cast(_ModelT, model.parse_obj(value))  # pyright: ignore[reportDeprecated, reportUnnecessaryCast]


def field_is_required(field: FieldInfo) -> bool:
    return field.required if PYDANTIC_V1 else field.is_required()  # type: ignore


def field_get_default(field: FieldInfo) -> Any:
    default = field.get_default()
    if PYDANTIC_V1:
        return default

    from pydantic_core import PydanticUndefined

    # v2 reports "no default" as a sentinel; callers expect `None`.
    return None if default == PydanticUndefined else default


def field_outer_type(field: FieldInfo) -> Any:
    return field.outer_type_ if PYDANTIC_V1 else field.annotation  # type: ignore


def get_model_config(model: type[pydantic.BaseModel]) -> Any:
    return model.__config__ if PYDANTIC_V1 else model.model_config  # type: ignore


def get_model_fields(model: type[pydantic.BaseModel]) -> dict[str, FieldInfo]:
    return model.__fields__ if PYDANTIC_V1 else model.model_fields  # type: ignore


def model_copy(model: _ModelT, *, deep: bool = False) -> _ModelT:
    return model.copy(deep=deep) if PYDANTIC_V1 else model.model_copy(deep=deep)  # type: ignore


def model_json(model: pydantic.BaseModel, *, indent: int | None = None) -> str:
    return model.json(indent=indent) if PYDANTIC_V1 else model.model_dump_json(indent=indent)  # type: ignore


class _ModelDumpKwargs(TypedDict, total=False):
    by_alias: bool


def model_dump(
    model: pydantic.BaseModel,
    *,
    exclude: IncEx | None = None,
    exclude_unset: bool = False,
    exclude_defaults: bool = False,
    warnings: bool = True,
    mode: Literal["json", "python"] = "python",
    by_alias: bool | None = None,
) -> dict[str, Any]:
    has_model_dump = (not PYDANTIC_V1) or hasattr(model, "model_dump")
    if not has_model_dump:
        return cast(
            "dict[str, Any]",
            model.dict(  # pyright: ignore[reportDeprecated, reportUnnecessaryCast]
                exclude=exclude,
                exclude_unset=exclude_unset,
                exclude_defaults=exclude_defaults,
                by_alias=bool(by_alias),
            ),
        )

    # `by_alias` is passed only when the caller chose one, so the model's own default applies otherwise.
    alias_choice: _ModelDumpKwargs = {} if by_alias is None else {"by_alias": by_alias}
    return model.model_dump(
        mode=mode,
        exclude=exclude,
        exclude_unset=exclude_unset,
        exclude_defaults=exclude_defaults,
        # v1 has no `warnings` argument, so its models always warn.
        warnings=True if PYDANTIC_V1 else warnings,
        **alias_choice,
    )


def model_parse(model: type[_ModelT], data: Any) -> _ModelT:
    if not PYDANTIC_V1:
        return model.model_validate(data)
    return model.parse_obj(data)  # pyright: ignore[reportDeprecated]


# A generic model needs its own base in v1. v2 needs none, but a subclass of our own keeps the method
# resolution order the same on both majors.
if TYPE_CHECKING:

    class GenericModel(pydantic.BaseModel): ...

elif PYDANTIC_V1:
    import pydantic.generics

    class GenericModel(pydantic.generics.GenericModel, pydantic.BaseModel): ...

else:

    class GenericModel(pydantic.BaseModel): ...


if TYPE_CHECKING:
    cached_property = property

    class typed_cached_property(Generic[_T]):
        """What `functools.cached_property` is to a type checker.

        Unlike `property`, it may be assigned to, which this type allows; it is kept apart from
        `property` because editors treat `property` specially.
        """

        func: Callable[[Any], _T]
        attrname: str | None

        def __init__(self, func: Callable[[Any], _T]) -> None: ...

        @overload
        def __get__(self, instance: None, owner: type[Any] | None = None) -> Self: ...

        @overload
        def __get__(self, instance: object, owner: type[Any] | None = None) -> _T: ...

        def __get__(self, instance: object, owner: type[Any] | None = None) -> _T | Self:
            raise NotImplementedError()

        def __set_name__(self, owner: type[Any], name: str) -> None: ...

        # The runtime class has no `__set__`, yet the cached value may be replaced.
        def __set__(self, instance: object, value: _T) -> None: ...

else:
    from functools import cached_property as cached_property

    typed_cached_property = cached_property
