from __future__ import annotations

from typing import Any, Dict, Type, TypeVar

import pydantic

from ._compat import PYDANTIC_V1

__all__ = ["BaseModel"]

_ModelT = TypeVar("_ModelT", bound="BaseModel")


class BaseModel(pydantic.BaseModel):
    """The base of every response model: unknown fields are kept, never dropped."""

    if PYDANTIC_V1:

        class Config:
            extra = pydantic.Extra.allow

    else:
        model_config = pydantic.ConfigDict(extra="allow")

    def to_dict(self, *, use_api_names: bool = True, exclude_unset: bool = True) -> Dict[str, Any]:
        """The model as a dictionary of JSON values, keyed by the API's own field names."""
        if PYDANTIC_V1:
            return self.dict(by_alias=use_api_names, exclude_unset=exclude_unset)
        return self.model_dump(mode="json", by_alias=use_api_names, exclude_unset=exclude_unset)

    def to_json(self, *, use_api_names: bool = True, exclude_unset: bool = True) -> str:
        """The model as a JSON string, keyed by the API's own field names."""
        if PYDANTIC_V1:
            return self.json(by_alias=use_api_names, exclude_unset=exclude_unset)
        return self.model_dump_json(by_alias=use_api_names, exclude_unset=exclude_unset)

    @classmethod
    def construct_from(cls: Type[_ModelT], data: Dict[str, Any]) -> _ModelT:
        """Builds the model from response data without validating it."""
        if PYDANTIC_V1:
            return cls.construct(**data)
        return cls.model_construct(**data)
