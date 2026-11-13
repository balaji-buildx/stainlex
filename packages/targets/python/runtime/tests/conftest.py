from __future__ import annotations

# `_utils` and `_files` import each other, so `_utils` must be imported first, as a full SDK's package
# `__init__.py` does before it imports anything that reads files.
import _stainlex_pkg._utils  # noqa: F401  # pyright: ignore[reportUnusedImport]
