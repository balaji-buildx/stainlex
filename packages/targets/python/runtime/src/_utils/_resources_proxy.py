from __future__ import annotations

import importlib
from typing import Any
from typing_extensions import override

from ._proxy import LazyProxy


class ResourcesProxy(LazyProxy[Any]):
    """Lets `_stainlex_pkg.resources` be used after a plain `import _stainlex_pkg`.

    The `_stainlex_pkg.resources` module is imported the first time it is used, not when the
    package is.
    """

    @override
    def __load__(self) -> Any:
        return importlib.import_module("_stainlex_pkg.resources")


resources = ResourcesProxy().__as_proxied__()
