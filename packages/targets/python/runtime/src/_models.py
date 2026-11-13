from __future__ import annotations

from typing import IO, TYPE_CHECKING, Any, Dict, Type, Union, TypeVar, Callable, Iterable, Optional, AsyncIterable, cast
from typing_extensions import Unpack, Required, TypedDict, final

import pydantic

from ._types import Body, Query, Headers, Timeout, NotGiven, AnyMapping, HttpxRequestFiles
from ._utils import strip_not_given
from ._compat import PYDANTIC_V1, GenericModel as BaseGenericModel

__all__ = ["BaseModel", "GenericModel"]

_ModelT = TypeVar("_ModelT", bound="BaseModel")


class BaseModel(pydantic.BaseModel):
    if PYDANTIC_V1:

        class Config:
            extra = pydantic.Extra.allow

    else:
        model_config = pydantic.ConfigDict(extra="allow")

    def to_dict(self, *, use_api_names: bool = True, exclude_unset: bool = True) -> Dict[str, Any]:
        if PYDANTIC_V1:
            return self.dict(by_alias=use_api_names, exclude_unset=exclude_unset)
        return self.model_dump(mode="json", by_alias=use_api_names, exclude_unset=exclude_unset)

    def to_json(self, *, use_api_names: bool = True, exclude_unset: bool = True) -> str:
        if PYDANTIC_V1:
            return self.json(by_alias=use_api_names, exclude_unset=exclude_unset)
        return self.model_dump_json(by_alias=use_api_names, exclude_unset=exclude_unset)

    @classmethod
    def construct_from(cls: Type[_ModelT], data: Dict[str, Any]) -> _ModelT:
        if PYDANTIC_V1:
            return cls.construct(**data)
        return cls.model_construct(**data)


# Type checkers see one model base; at run time a generic model also takes v1's generic base.
if TYPE_CHECKING:
    GenericModel = BaseModel
else:

    class GenericModel(BaseGenericModel, BaseModel):
        pass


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
