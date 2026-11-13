import json
from typing import Any
from datetime import datetime
from typing_extensions import override

import pydantic

from .._compat import model_dump


def openapi_dumps(obj: Any) -> bytes:
    """
    Serialize an object to UTF-8 encoded JSON bytes.

    Beyond what `json.dumps` handles, a `datetime` becomes its ISO 8601 text and a
    `pydantic.BaseModel` the fields that were set, under their API names.
    """
    # The separators, `ensure_ascii` and `allow_nan` match what httpx uses for a `json=` body.
    text = json.dumps(obj, cls=_CustomEncoder, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
    return text.encode()


class _CustomEncoder(json.JSONEncoder):
    @override
    def default(self, o: Any) -> Any:
        if isinstance(o, pydantic.BaseModel):
            return model_dump(o, exclude_unset=True, mode="json", by_alias=True)
        if isinstance(o, datetime):
            return o.isoformat()
        return super().default(o)
