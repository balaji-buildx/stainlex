from __future__ import annotations

from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from ._client import __CLIENT__


class SyncAPIResource:
    _client: __CLIENT__

    def __init__(self, client: __CLIENT__) -> None:
        self._client = client
        self._get = client.get
        self._get_api_list = client.get_api_list
