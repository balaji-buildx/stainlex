from typing import Optional

from functools import cached_property

from .resources import Items


class DemoClient:
    def __init__(self, *, api_key: Optional[str] = None, timeout: float = 10) -> None:
        self.api_key = api_key

    @cached_property
    def items(self) -> Items:
        return Items()

    @staticmethod
    def default_headers() -> "dict[str, str]":
        return {}

    def _internal(self) -> None:
        return None


Client = DemoClient
