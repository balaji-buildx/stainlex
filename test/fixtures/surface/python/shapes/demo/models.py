from enum import Enum
from typing import List, Optional, Union
from typing_extensions import Literal, NotRequired, Required, TypedDict

from pydantic import BaseModel, Field

__all__ = ["Message", "Params", "Status", "Color", "Entity"]


class Entity(BaseModel):
    created_at: int


class Message(Entity):
    id: str
    role: Literal["user", "assistant"]
    parent: Optional[str] = None
    tags: List[str] = Field(default_factory=list)
    title: str = Field(alias="name")


class Params(TypedDict, total=False):
    name: Required[str]
    limit: int
    cursor: NotRequired[Optional[str]]


Status = Union[Literal["open"], Literal["closed"]]


class Color(Enum):
    RED = "red"
    BLUE = "blue"
