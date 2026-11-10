from __future__ import annotations

from typing import Literal, Mapping, Union

import httpx

__all__ = ["NotGiven", "not_given", "NOT_GIVEN", "Omit", "omit", "Headers", "Query", "Body", "Timeout"]


class NotGiven:
    """Marks an argument the caller left out, as distinct from an explicit `None`."""

    def __bool__(self) -> Literal[False]:
        return False

    def __repr__(self) -> str:
        return "NOT_GIVEN"


not_given = NotGiven()
NOT_GIVEN = not_given


class Omit:
    """Marks a default the caller wants removed from the request, such as a default header."""

    def __bool__(self) -> Literal[False]:
        return False


omit = Omit()

Headers = Mapping[str, Union[str, Omit]]
Query = Mapping[str, object]
Body = object
Timeout = Union[float, httpx.Timeout, None]
