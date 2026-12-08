from __future__ import annotations

import os
import inspect
import weakref
from typing import (
    IO,
    TYPE_CHECKING,
    Any,
    # @stainlex-slot requestSecurityOption
    Dict,
    # @stainlex-slot-end
    Type,
    Tuple,
    Union,
    Generic,
    TypeVar,
    Callable,
    Iterable,
    Optional,
    AsyncIterable,
    cast,
)
from datetime import date, datetime
from contextlib import suppress
from typing_extensions import (
    List,
    Unpack,
    Literal,
    ClassVar,
    Protocol,
    Required,
    Annotated,
    ParamSpec,
    TypeAlias,
    TypedDict,
    TypeGuard,
    final,
    override,
    runtime_checkable,
)

import pydantic
from pydantic.fields import FieldInfo

from ._types import (
    Body,
    IncEx,
    Query,
    ModelT,
    Headers,
    Timeout,
    NotGiven,
    AnyMapping,
    HttpxRequestFiles,
)
from ._utils import (
    PropertyInfo,
    is_list,
    is_given,
    json_safe,
    lru_cache,
    is_mapping,
    parse_date,
    coerce_boolean,
    parse_datetime,
    strip_not_given,
    extract_type_arg,
    is_annotated_type,
    is_type_alias_type,
    strip_annotated_type,
)
from ._compat import (
    PYDANTIC_V1,
    ConfigDict,
    GenericModel as BaseGenericModel,
    get_args,
    is_union,
    parse_obj,
    get_origin,
    is_literal_type,
    get_model_config,
    get_model_fields,
    field_get_default,
)
from ._constants import RAW_RESPONSE_HEADER

if TYPE_CHECKING:
    from pydantic import GetCoreSchemaHandler, ValidatorFunctionWrapHandler
    from pydantic_core import CoreSchema, core_schema
    from pydantic_core.core_schema import ModelField, ModelSchema, LiteralSchema, ModelFieldsSchema
else:
    # pydantic_core comes with Pydantic v2 only; v1 never builds a core schema.
    try:
        from pydantic_core import CoreSchema, core_schema
    except ImportError:
        CoreSchema = None
        core_schema = None

__all__ = ["BaseModel", "GenericModel"]

_T = TypeVar("_T")
_BaseModelT = TypeVar("_BaseModelT", bound="BaseModel")

P = ParamSpec("P")


@runtime_checkable
class _ConfigProtocol(Protocol):
    allow_population_by_field_name: bool


def _refuse_v2_only_arguments(arguments: Iterable[Tuple[str, bool]]) -> None:
    """Raises for the first argument, in the order given, that asks for something only v2 can do."""
    for name, is_used in arguments:
        if is_used:
            raise ValueError(f"{name} is only supported in Pydantic v2")


class BaseModel(pydantic.BaseModel):
    """The base of every response model.

    Fields the API sends that the model does not declare are kept, so a newer API never breaks an
    older SDK, and a model is built from a response without validation (see `construct`).
    """

    if PYDANTIC_V1:

        @property
        @override
        def model_fields_set(self) -> set[str]:
            # v2's name for the fields the data set, read from where v1 keeps them.
            return self.__fields_set__  # type: ignore

        class Config(pydantic.BaseConfig):  # pyright: ignore[reportDeprecated]
            extra: Any = pydantic.Extra.allow  # type: ignore
    else:
        model_config: ClassVar[ConfigDict] = ConfigDict(
            extra="allow", defer_build=coerce_boolean(os.environ.get("DEFER_PYDANTIC_BUILD", "true"))
        )

    def to_dict(
        self,
        *,
        mode: Literal["json", "python"] = "python",
        use_api_names: bool = True,
        exclude_unset: bool = True,
        exclude_defaults: bool = False,
        exclude_none: bool = False,
        warnings: bool = True,
    ) -> dict[str, object]:
        """The model as a dictionary, nested models included.

        Keys are the API's own names unless `use_api_names=False` asks for the Python attribute
        names, and only the fields the data actually set appear unless `exclude_unset=False`.

        Args:
            mode: `"python"` keeps values such as `datetime` as they are; `"json"` turns them into
                values JSON can hold, such as ISO 8601 strings.
            use_api_names: Key each field by its API name rather than its attribute name.
            exclude_unset: Leave out fields the data did not set.
            exclude_defaults: Leave out fields that hold their default value.
            exclude_none: Leave out fields whose value is `None`.
            warnings: Report values that do not serialize cleanly. Pydantic v2 only.
        """
        return self.model_dump(
            mode=mode,
            by_alias=use_api_names,
            exclude_unset=exclude_unset,
            exclude_defaults=exclude_defaults,
            exclude_none=exclude_none,
            warnings=warnings,
        )

    def to_json(
        self,
        *,
        indent: int | None = 2,
        use_api_names: bool = True,
        exclude_unset: bool = True,
        exclude_defaults: bool = False,
        exclude_none: bool = False,
        warnings: bool = True,
    ) -> str:
        """The model as a JSON string, keyed and filtered as `to_dict` does, indented by default.

        Args:
            indent: Spaces per nesting level; `None` writes the JSON on one line.
            use_api_names: Key each field by its API name rather than its attribute name.
            exclude_unset: Leave out fields the data did not set.
            exclude_defaults: Leave out fields that hold their default value.
            exclude_none: Leave out fields whose value is `None`.
            warnings: Report values that do not serialize cleanly. Pydantic v2 only.
        """
        return self.model_dump_json(
            indent=indent,
            by_alias=use_api_names,
            exclude_unset=exclude_unset,
            exclude_defaults=exclude_defaults,
            exclude_none=exclude_none,
            warnings=warnings,
        )

    @override
    def __str__(self) -> str:
        return f"{self.__repr_name__()}({self.__repr_str__(', ')})"  # type: ignore[misc]

    @classmethod
    @override
    def construct(  # pyright: ignore[reportIncompatibleMethodOverride]
        __cls: Type[ModelT],
        _fields_set: set[str] | None = None,
        **values: object,
    ) -> ModelT:
        """Builds the model from API data without validating it.

        Unlike Pydantic's own `construct`, nested models, lists, dictionaries, unions and dates
        inside the data are built too, each as loosely as `construct_type` builds it. A value that
        does not fit its field is kept as it came. Keys the model does not declare are kept as
        extra fields.
        """
        model = __cls.__new__(__cls)
        fields_set: set[str] = set() if _fields_set is None else _fields_set
        declared = get_model_fields(__cls)
        accepts_field_names = _accepts_field_names(__cls)

        field_values: dict[str, object] = {}
        for name, field in declared.items():
            key = _input_key(name, field, values, accepts_field_names=accepts_field_names)
            if key in values:
                field_values[name] = _construct_field(value=values[key], field=field, key=key)
                fields_set.add(name)
            else:
                field_values[name] = field_get_default(field)

        extras = _construct_extras(__cls, values, declared)
        if PYDANTIC_V1:
            # v1 keeps extra fields beside the declared ones and counts them as set.
            field_values.update(extras)
            fields_set.update(extras)

        object.__setattr__(model, "__dict__", field_values)
        if PYDANTIC_V1:
            model._init_private_attributes()  # type: ignore
            object.__setattr__(model, "__fields_set__", fields_set)
        else:
            # The attributes Pydantic v2's own `model_construct` sets on a new instance.
            object.__setattr__(model, "__pydantic_private__", None)
            object.__setattr__(model, "__pydantic_extra__", extras)
            object.__setattr__(model, "__pydantic_fields_set__", fields_set)
        return model

    if not TYPE_CHECKING:
        # v2's name for the same builder. Hidden from type checkers, whose signature for it differs.
        model_construct = construct

    if PYDANTIC_V1:
        # v2's dump methods on v1, so a caller can use one spelling whichever major is installed.
        # Arguments only v2 understands are refused rather than silently ignored.

        @override
        def model_dump(
            self,
            *,
            mode: Literal["json", "python"] | str = "python",
            include: IncEx | None = None,
            exclude: IncEx | None = None,
            context: Any | None = None,
            by_alias: bool | None = None,
            exclude_unset: bool = False,
            exclude_defaults: bool = False,
            exclude_none: bool = False,
            exclude_computed_fields: bool = False,
            round_trip: bool = False,
            warnings: bool | Literal["none", "warn", "error"] = True,
            fallback: Callable[[Any], Any] | None = None,
            serialize_as_any: bool = False,
        ) -> dict[str, Any]:
            """The model as a dictionary, as Pydantic v2's `model_dump` gives it.

            Args:
                mode: `"python"` keeps values as they are; `"json"` makes them JSON-ready.
                include: The fields to keep.
                exclude: The fields to leave out.
                context: v2 only.
                by_alias: Key each field by its alias.
                exclude_unset: Leave out fields the data did not set.
                exclude_defaults: Leave out fields that hold their default value.
                exclude_none: Leave out fields whose value is `None`.
                exclude_computed_fields: v2 only.
                round_trip: v2 only.
                warnings: v2 only.
                fallback: v2 only.
                serialize_as_any: v2 only.

            Returns:
                The dictionary.
            """
            if mode not in {"json", "python"}:
                raise ValueError("mode must be either 'json' or 'python'")
            _refuse_v2_only_arguments(
                [
                    ("round_trip", round_trip != False),
                    ("warnings", warnings != True),
                    ("context", context is not None),
                    ("serialize_as_any", serialize_as_any != False),
                    ("fallback", fallback is not None),
                    ("exclude_computed_fields", exclude_computed_fields != False),
                ]
            )
            dumped = super().dict(  # pyright: ignore[reportDeprecated]
                include=include,
                exclude=exclude,
                by_alias=bool(by_alias),
                exclude_unset=exclude_unset,
                exclude_defaults=exclude_defaults,
                exclude_none=exclude_none,
            )
            if mode == "json":
                return cast("dict[str, Any]", json_safe(dumped))
            return dumped

        @override
        def model_dump_json(
            self,
            *,
            indent: int | None = None,
            ensure_ascii: bool = False,
            include: IncEx | None = None,
            exclude: IncEx | None = None,
            context: Any | None = None,
            by_alias: bool | None = None,
            exclude_unset: bool = False,
            exclude_defaults: bool = False,
            exclude_none: bool = False,
            exclude_computed_fields: bool = False,
            round_trip: bool = False,
            warnings: bool | Literal["none", "warn", "error"] = True,
            fallback: Callable[[Any], Any] | None = None,
            serialize_as_any: bool = False,
        ) -> str:
            """The model as a JSON string, as Pydantic v2's `model_dump_json` gives it.

            Args:
                indent: Spaces per nesting level; `None` writes one line.
                ensure_ascii: v2 only.
                include: The fields to keep.
                exclude: The fields to leave out.
                context: v2 only.
                by_alias: Key each field by its alias.
                exclude_unset: Leave out fields the data did not set.
                exclude_defaults: Leave out fields that hold their default value.
                exclude_none: Leave out fields whose value is `None`.
                exclude_computed_fields: v2 only.
                round_trip: v2 only.
                warnings: v2 only.
                fallback: v2 only.
                serialize_as_any: v2 only.

            Returns:
                The JSON text.
            """
            _refuse_v2_only_arguments(
                [
                    ("round_trip", round_trip != False),
                    ("warnings", warnings != True),
                    ("context", context is not None),
                    ("serialize_as_any", serialize_as_any != False),
                    ("fallback", fallback is not None),
                    ("ensure_ascii", ensure_ascii != False),
                    ("exclude_computed_fields", exclude_computed_fields != False),
                ]
            )
            return super().json(  # type: ignore[reportDeprecated]
                indent=indent,
                include=include,
                exclude=exclude,
                by_alias=bool(by_alias),
                exclude_unset=exclude_unset,
                exclude_defaults=exclude_defaults,
                exclude_none=exclude_none,
            )


def _accepts_field_names(model: type[pydantic.BaseModel]) -> bool:
    """Whether the model's config lets data name a field by its attribute name as well as its alias."""
    config = get_model_config(model)
    if isinstance(config, _ConfigProtocol):
        return config.allow_population_by_field_name
    return bool(config.get("populate_by_name"))


def _input_key(name: str, field: FieldInfo, values: dict[str, object], *, accepts_field_names: bool) -> str:
    """The key the data holds a field under: its alias, or its own name when it has no alias, or
    when the data lacks the alias and the model accepts field names."""
    alias = field.alias
    if alias is None or (accepts_field_names and alias not in values):
        return name
    return alias


def _construct_extras(
    model: type[pydantic.BaseModel], values: dict[str, object], declared: dict[str, FieldInfo]
) -> dict[str, object]:
    """The data's keys the model does not declare, built as the model's extra-field type if it names one."""
    extra_type = _get_extra_fields_type(model)
    return {
        key: value if extra_type is None else construct_type(value=value, type_=extra_type)
        for key, value in values.items()
        if key not in declared
    }


class _EagerIterable(list[_T], Generic[_T]):
    """A field type that takes any iterable, a generator included, reads it at once and checks
    every item when the model is validated.

    The validated value keeps the container type it came in where that type can be rebuilt from a
    list (a `set` stays a `set`); it is always written out as a list.
    """

    @classmethod
    def __get_pydantic_core_schema__(
        cls,
        source_type: Any,
        handler: GetCoreSchemaHandler,
    ) -> CoreSchema:
        item_type = (get_args(source_type) or (Any,))[0]
        items_schema: CoreSchema = core_schema.list_schema(handler.generate_schema(item_type))
        writes_a_list = core_schema.plain_serializer_function_ser_schema(cls._serialize, info_arg=False)
        return core_schema.no_info_wrap_validator_function(cls._validate, items_schema, serialization=writes_a_list)

    @staticmethod
    def _validate(v: Iterable[_T], handler: "ValidatorFunctionWrapHandler") -> Any:
        container: type[Any] = type(v)
        if isinstance(v, list):
            items: list[_T] = v
        else:
            try:
                items = list(v)
            except TypeError as e:
                raise TypeError("Value is not iterable") from e

        validated: list[_T] = handler(items)
        # A string built from a list would be the list's repr, so a str container is not rebuilt.
        if container is list or issubclass(container, str):
            return validated
        try:
            return container(validated)
        except (TypeError, ValueError):
            return validated

    @staticmethod
    def _serialize(v: Iterable[_T]) -> list[_T]:
        """Writes the value as a list, which every serializer accepts."""
        return v if isinstance(v, list) else list(v)


EagerIterable: TypeAlias = Annotated[Iterable[_T], _EagerIterable]


def _construct_field(value: object, field: FieldInfo, key: str) -> object:
    """One declared field's value built to its annotation; a `None` value takes the field's default."""
    if value is None:
        return field_get_default(field)

    annotation = cast(type, field.outer_type_) if PYDANTIC_V1 else field.annotation  # type: ignore
    if annotation is None:
        raise RuntimeError(f"Unexpected field type is None for {key}")

    return construct_type(value=value, type_=annotation, metadata=getattr(field, "metadata", None))


def _get_extra_fields_type(cls: type[pydantic.BaseModel]) -> type | None:
    """The class a v2 model types its extra fields as, if its schema names one. v1 has none."""
    if PYDANTIC_V1:
        return None

    schema = cls.__pydantic_core_schema__
    fields_schema = schema["schema"] if schema["type"] == "model" else None
    if fields_schema is None or fields_schema["type"] != "model-fields":
        return None
    extras_schema = fields_schema.get("extras_schema")
    if extras_schema and "cls" in extras_schema:
        return extras_schema["cls"]  # type: ignore[no-any-return]
    return None


def is_basemodel(type_: type) -> bool:
    """Whether the type is one of our models, or a union with one of our models among its variants."""
    if is_union(type_):
        return any(is_basemodel(variant) for variant in get_args(type_))
    return is_basemodel_type(type_)


def is_basemodel_type(type_: type) -> TypeGuard[type[BaseModel] | type[GenericModel]]:
    """Whether the type, or the generic it parameterises, is a subclass of our model bases."""
    origin = get_origin(type_) or type_
    return inspect.isclass(origin) and issubclass(origin, (BaseModel, GenericModel))


def build(
    base_model_cls: Callable[P, _BaseModelT],
    *args: P.args,
    **kwargs: P.kwargs,
) -> _BaseModelT:
    """Builds a model from keyword arguments without validation, type-checked against its fields.

    It is `construct_type` for when the values are written by hand rather than read from a response:
    `build(Card, id="card_123", last_four="4242")`.
    """
    if args:
        raise TypeError(
            "Received positional arguments which are not supported; Keyword arguments must be used instead",
        )
    return cast(_BaseModelT, construct_type(type_=base_model_cls, value=kwargs))


def construct_type_unchecked(*, value: object, type_: type[_T]) -> _T:
    """`construct_type`, typed as returning the given type, which the result is not checked to be."""
    return cast(_T, construct_type(value=value, type_=type_))


def construct_type(*, value: object, type_: object, metadata: Optional[List[Any]] = None) -> object:
    """Builds the value as the given type as far as it fits, nested values included, without validation.

    Models, lists and dictionaries of them, unions and dates are built; anything that does not fit
    is returned as it came. `metadata` is a field's `Annotated` metadata when the caller has
    already unwrapped it.
    """
    alias_type: object = None
    target = cast("type[object]", type_)
    if is_type_alias_type(target):
        # Kept so a union validates against the alias, which resolves its forward references.
        alias_type = target  # type: ignore[unreachable]
        target = target.__value__  # type: ignore[unreachable]

    if metadata:
        annotations: Tuple[Any, ...] = tuple(metadata)
    elif is_annotated_type(target):
        annotations = get_args(target)[1:]
        target = extract_type_arg(target, 0)
    else:
        annotations = ()

    origin = get_origin(target) or target
    if is_union(origin):
        return _construct_union(value, union=target, validate_as=alias_type or target, annotations=annotations)
    if origin == dict:
        return _construct_dict(value, target)
    if not is_literal_type(target) and is_basemodel_type(origin):
        return _construct_model(value, target)
    if origin == list:
        if not is_list(value):
            return value
        item_type = get_args(target)[0]
        return [construct_type(value=item, type_=item_type) for item in value]
    if origin == float:
        return _construct_float(value)
    if target == datetime:
        return _parse_or_keep(parse_datetime, value)
    if target == date:
        return _parse_or_keep(parse_date, value)
    return value


def _construct_union(value: object, *, union: type, validate_as: object, annotations: Tuple[Any, ...]) -> object:
    """A union's value: validated when it fits outright, else the variant its discriminator names,
    else the first variant that builds without raising."""
    with suppress(Exception):
        return validate_type(type_=cast("type[object]", validate_as), value=value)

    # Data that fails validation still gets the variant its discriminator names, so code that
    # checks which class it holds sees the right one.
    details = _build_discriminated_union_meta(union=union, meta_annotations=annotations)
    if details is not None and is_mapping(value):
        tag = value.get(details.field_alias_from or details.field_name)
        variant_type = details.mapping.get(tag) if tag and isinstance(tag, str) else None
        if variant_type:
            return construct_type(type_=variant_type, value=value)

    for variant in get_args(union):
        with suppress(Exception):
            return construct_type(value=value, type_=variant)

    raise RuntimeError(f"Could not convert data into a valid instance of {union}")


def _construct_dict(value: object, dict_type: type) -> object:
    if not is_mapping(value):
        return value
    _, item_type = get_args(dict_type)
    return {key: construct_type(value=item, type_=item_type) for key, item in value.items()}


def _construct_model(value: object, model_type: Any) -> object:
    """A model from a mapping, or a list of models from a list of mappings; anything else as it came."""
    if is_list(value):
        return [model_type.construct(**item) if is_mapping(item) else item for item in value]
    if is_mapping(value):
        return model_type.construct(**value)
    return value


def _construct_float(value: object) -> object:
    """An int is read as a float when the float holds the same number; anything else as it came."""
    if not isinstance(value, int):
        return value
    as_float = float(value)
    return as_float if as_float == value else value


def _parse_or_keep(parse: Callable[[Any], object], value: object) -> object:
    try:
        return parse(value)
    except Exception:
        return value


@runtime_checkable
class CachedDiscriminatorType(Protocol):
    __discriminator__: DiscriminatorDetails


DISCRIMINATOR_CACHE: weakref.WeakKeyDictionary[type, DiscriminatorDetails] = weakref.WeakKeyDictionary()


class DiscriminatorDetails:
    """How a discriminated union tells its variants apart: the field read and the class each value names."""

    field_name: str
    """The discriminator's attribute name on each variant model, such as `type`."""

    field_alias_from: str | None
    """The discriminator's key in the API data, when the field is aliased; the attribute name is read otherwise."""

    mapping: dict[str, type]
    """Each discriminator value and the variant class it selects, such as `{"card": Card}`."""

    def __init__(
        self,
        *,
        mapping: dict[str, type],
        discriminator_field: str,
        discriminator_alias: str | None,
    ) -> None:
        self.mapping = mapping
        self.field_name = discriminator_field
        self.field_alias_from = discriminator_alias


def _build_discriminated_union_meta(*, union: type, meta_annotations: tuple[Any, ...]) -> DiscriminatorDetails | None:
    """The union's discriminator details, read once per union and cached; `None` when its
    annotations name no discriminator or no variant declares a string value for it."""
    cached = DISCRIMINATOR_CACHE.get(union)
    if cached is not None:
        return cached

    field_name = next(
        (
            annotation.discriminator
            for annotation in meta_annotations
            if isinstance(annotation, PropertyInfo) and annotation.discriminator is not None
        ),
        None,
    )
    if not field_name:
        return None

    mapping: dict[str, type] = {}
    alias: str | None = None
    for variant in get_args(union):
        variant = strip_annotated_type(variant)
        found = _read_discriminator_field(variant, field_name) if is_basemodel_type(variant) else None
        if found is None:
            continue
        # The variants are expected to agree on the alias; the last one read is used.
        alias, tags = found
        mapping.update((tag, variant) for tag in tags if isinstance(tag, str))

    if not mapping:
        return None

    details = DiscriminatorDetails(mapping=mapping, discriminator_field=field_name, discriminator_alias=alias)
    DISCRIMINATOR_CACHE.setdefault(union, details)
    return details


def _read_discriminator_field(
    variant: type[BaseModel] | type[GenericModel], field_name: str
) -> Tuple[str | None, Tuple[Any, ...]] | None:
    """A variant's alias for the discriminator field and the literal values it declares for it, or
    `None` when the variant has no such field."""
    if PYDANTIC_V1:
        field_info = cast("dict[str, FieldInfo]", variant.__fields__).get(field_name)  # pyright: ignore[reportDeprecated, reportUnnecessaryCast, reportAttributeAccessIssue]
        if not field_info:
            return None
        annotation = getattr(field_info, "annotation", None)
        tags = get_args(annotation) if annotation and is_literal_type(annotation) else ()
        return field_info.alias, tags

    field = _extract_field_schema_pv2(variant, field_name)
    if not field:
        return None
    field_schema = field["schema"]
    tags = tuple(cast("LiteralSchema", field_schema)["expected"]) if field_schema["type"] == "literal" else ()
    return field.get("serialization_alias"), tags


def _extract_field_schema_pv2(model: type[BaseModel], field_name: str) -> ModelField | None:
    """One field's entry in a v2 model's core schema, or `None` when the schema is not a plain model's."""
    schema = model.__pydantic_core_schema__
    if schema["type"] == "definitions":
        schema = schema["schema"]
    if schema["type"] != "model":
        return None

    fields_schema = cast("ModelSchema", schema)["schema"]
    if fields_schema["type"] != "model-fields":
        return None

    field = cast("ModelFieldsSchema", fields_schema)["fields"].get(field_name)
    return cast("ModelField", field) if field else None  # pyright: ignore[reportUnnecessaryCast]


def validate_type(*, type_: type[_T], value: object) -> _T:
    """Validates the value as the type, raising Pydantic's validation error when it does not fit."""
    if inspect.isclass(type_) and issubclass(type_, pydantic.BaseModel):
        return cast(_T, parse_obj(type_, value))
    return cast(_T, _validate_non_model_type(type_=type_, value=value))


def set_pydantic_config(typ: Any, config: pydantic.ConfigDict) -> None:
    """Gives a type a Pydantic config, as `__pydantic_config__`. Pydantic v1 does not read it."""
    setattr(typ, "__pydantic_config__", config)  # noqa: B010


# At run time a generic model also takes v1's generic base; type checkers see one model base.
if TYPE_CHECKING:
    GenericModel = BaseModel
else:

    class GenericModel(BaseGenericModel, BaseModel):
        pass


if not PYDANTIC_V1:
    from pydantic import TypeAdapter as _TypeAdapter

    # One adapter per type, built on first use: building an adapter is the costly part.
    _CachedTypeAdapter = cast("TypeAdapter[object]", lru_cache(maxsize=None)(_TypeAdapter))

    if TYPE_CHECKING:
        from pydantic import TypeAdapter
    else:
        TypeAdapter = _CachedTypeAdapter

    def _validate_non_model_type(*, type_: type[_T], value: object) -> _T:
        return TypeAdapter(type_).validate_python(value)

elif not TYPE_CHECKING:

    class RootModel(GenericModel, Generic[_T]):
        """v1's stand-in for a type adapter: a model whose one field, `__root__`, holds the value.

        `RootModel[int](__root__="5").__root__` is `5`.
        """

        __root__: _T

    def _validate_non_model_type(*, type_: type[_T], value: object) -> _T:
        return cast(_T, RootModel[type_].validate(value).__root__)  # type: ignore


class FinalRequestOptionsInput(TypedDict, total=False):
    method: Required[str]
    url: Required[str]
    params: Query
    headers: Headers
    max_retries: int
    timeout: float | Timeout | None
    files: HttpxRequestFiles | None
    idempotency_key: str
    content: Union[bytes, bytearray, IO[bytes], Iterable[bytes], AsyncIterable[bytes], None]
    json_data: Body
    extra_json: AnyMapping
    follow_redirects: bool
    # @stainlex-slot requestSecurityOption
    security: List[Dict[str, List[str]]]
    # @stainlex-slot-end


@final
class FinalRequestOptions(pydantic.BaseModel):
    method: str
    url: str
    params: Query = {}
    headers: Union[Headers, NotGiven] = NotGiven()
    max_retries: Union[int, NotGiven] = NotGiven()
    timeout: Union[float, Timeout, None, NotGiven] = NotGiven()
    files: Union[HttpxRequestFiles, None] = None
    idempotency_key: Union[str, None] = None
    post_parser: Union[Callable[[Any], Any], NotGiven] = NotGiven()
    follow_redirects: Union[bool, None] = None
    # @stainlex-slot requestSecurityOption
    # The alternatives the call may authenticate with, each scheme and its scopes. `None` sends every scheme.
    security: Union[List[Dict[str, List[str]]], None] = None
    # @stainlex-slot-end

    content: Union[bytes, bytearray, IO[bytes], Iterable[bytes], AsyncIterable[bytes], None] = None
    # The request body. Not `json`, which pydantic's own model API already uses.
    json_data: Union[Body, None] = None
    extra_json: Union[AnyMapping, None] = None

    if PYDANTIC_V1:

        class Config(pydantic.BaseConfig):  # pyright: ignore[reportDeprecated]
            arbitrary_types_allowed: bool = True

    else:
        model_config = pydantic.ConfigDict(arbitrary_types_allowed=True)

    def get_max_retries(self, max_retries: int) -> int:
        """This request's retry budget: its own when it set one, else the client's `max_retries`."""
        return max_retries if isinstance(self.max_retries, NotGiven) else self.max_retries

    def _strip_raw_response_header(self) -> None:
        """Drops the raw-response marker from the headers, on a copy, so a follow-up request (the next
        page) is parsed as a plain call."""
        if is_given(self.headers) and self.headers.get(RAW_RESPONSE_HEADER):
            self.headers = {key: value for key, value in self.headers.items() if key != RAW_RESPONSE_HEADER}

    @classmethod
    def construct(  # type: ignore
        cls,
        _fields_set: Optional[set[str]] = None,
        **values: Unpack[FinalRequestOptionsInput],
    ) -> FinalRequestOptions:
        """Builds the options without validation, dropping `NotGiven` entries from each mapping value."""
        fields = {name: strip_not_given(value) for name, value in values.items()}
        if PYDANTIC_V1:
            return cast(FinalRequestOptions, super().construct(_fields_set, **fields))  # pyright: ignore[reportDeprecated]
        return super().model_construct(_fields_set, **fields)

    if not TYPE_CHECKING:
        model_construct = construct
