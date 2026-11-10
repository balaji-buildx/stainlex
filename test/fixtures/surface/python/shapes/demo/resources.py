from typing import Iterator, Optional, overload
from typing_extensions import Literal

from .models import Message


class Items:
    @overload
    def create(self, *, name: str, stream: Literal[False] = False) -> Message: ...

    @overload
    def create(self, *, name: str, stream: Literal[True], retries: int) -> Iterator[Message]: ...

    def create(self, *, name, stream=False, retries=0):
        return None

    def get(self, item_id: str, /, expand: bool = False, *extras: str, **options: int) -> Optional[Message]:
        return None

    async def stream(self, name: str) -> None:
        return None
