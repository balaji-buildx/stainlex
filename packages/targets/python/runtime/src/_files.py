from __future__ import annotations

import io
import os
import pathlib
from typing import Sequence, cast, overload
from typing_extensions import TypeVar, TypeGuard

import anyio

from ._types import (
    FileTypes,
    FileContent,
    RequestFiles,
    HttpxFileTypes,
    Base64FileInput,
    HttpxFileContent,
    HttpxRequestFiles,
)
from ._utils import is_list, is_mapping, is_mapping_t, is_sequence_t

_T = TypeVar("_T")

# The path segment that steps into every entry of a list (see `extract_files`).
_ARRAY_SEGMENT = "<array>"


def is_base64_file_input(obj: object) -> TypeGuard[Base64FileInput]:
    return isinstance(obj, (io.IOBase, os.PathLike))


def is_file_content(obj: object) -> TypeGuard[FileContent]:
    return isinstance(obj, (bytes, tuple, io.IOBase, os.PathLike))


def assert_is_file_content(obj: object, *, key: str | None = None) -> None:
    if is_file_content(obj):
        return
    subject = f"Expected file input `{obj!r}`" if key is None else f"Expected entry at `{key}`"
    raise RuntimeError(
        f"{subject} to be bytes, an io.IOBase instance, PathLike or a tuple but received {type(obj)} instead."
    ) from None


def _unexpected_files(files: object) -> TypeError:
    return TypeError(f"Unexpected file type input {type(files)}, expected mapping or sequence")


def _not_a_file() -> TypeError:
    return TypeError("Expected file types input to be a FileContent type or to be a tuple")


@overload
def to_httpx_files(files: None) -> None: ...


@overload
def to_httpx_files(files: RequestFiles) -> HttpxRequestFiles: ...


def to_httpx_files(files: RequestFiles | None) -> HttpxRequestFiles | None:
    """The files in the form httpx sends: every path read into a (file name, bytes) pair."""
    if files is None:
        return None
    if is_mapping_t(files):
        return {key: _transform_file(file) for key, file in files.items()}
    if is_sequence_t(files):
        return [(key, _transform_file(file)) for key, file in files]
    raise _unexpected_files(files)


def _transform_file(file: FileTypes) -> HttpxFileTypes:
    # A tuple counts as file content, so it is passed on as it is, its members unread.
    if not is_file_content(file):
        raise _not_a_file()
    if isinstance(file, os.PathLike):
        path = pathlib.Path(file)
        return (path.name, path.read_bytes())
    return file


def read_file_content(file: FileContent) -> HttpxFileContent:
    return pathlib.Path(file).read_bytes() if isinstance(file, os.PathLike) else file


@overload
async def async_to_httpx_files(files: None) -> None: ...


@overload
async def async_to_httpx_files(files: RequestFiles) -> HttpxRequestFiles: ...


async def async_to_httpx_files(files: RequestFiles | None) -> HttpxRequestFiles | None:
    """`to_httpx_files()`, reading paths without blocking the event loop."""
    if files is None:
        return None
    if is_mapping_t(files):
        return {key: await _async_transform_file(file) for key, file in files.items()}
    if is_sequence_t(files):
        return [(key, await _async_transform_file(file)) for key, file in files]
    raise _unexpected_files(files)


async def _async_transform_file(file: FileTypes) -> HttpxFileTypes:
    if not is_file_content(file):
        raise _not_a_file()
    if isinstance(file, os.PathLike):
        path = anyio.Path(file)
        return (path.name, await path.read_bytes())
    return file


async def async_read_file_content(file: FileContent) -> HttpxFileContent:
    if isinstance(file, os.PathLike):
        return await anyio.Path(file).read_bytes()
    return file


def deepcopy_with_paths(item: _T, paths: Sequence[Sequence[str]]) -> _T:
    """Copy the dicts and lists that lie along `paths`, and share everything else.

    `extract_files` removes files from the structure it is given; copying only the containers on the
    file paths keeps the caller's data intact without copying all of it. With
    `paths=[["foo", "files", "file"]]`, the root, `foo` and `files` are copied, while a sibling such as
    `foo["bar"]` is the same object in the copy. `<array>` in a path steps into every entry of a list.
    """
    return _copy_along(item, paths, 0)


def _copy_along(item: _T, paths: Sequence[Sequence[str]], depth: int) -> _T:
    if not paths:
        return item
    if is_mapping(item):
        return _copy_mapping_along(item, paths, depth)
    if not is_list(item):
        return item

    # Only the paths that expect a list here continue into its entries.
    through_list = [path for path in paths if depth < len(path) and path[depth] == _ARRAY_SEGMENT]
    if not through_list:
        return cast(_T, item)
    return cast(_T, [_copy_along(entry, through_list, depth + 1) for entry in item])


def _copy_mapping_along(item: _T, paths: Sequence[Sequence[str]], depth: int) -> _T:
    """`_copy_along()` for a mapping: the paths are grouped by the key they continue through."""
    mapping = cast("dict[str, object]", item)
    paths_by_key: dict[str, list[Sequence[str]]] = {}
    for path in paths:
        if depth < len(path):
            paths_by_key.setdefault(path[depth], []).append(path)
    if not paths_by_key:
        # No path goes further, so nothing below is changed and no copy is needed.
        return item

    copied = dict(mapping)
    for key, continuing in paths_by_key.items():
        if key in copied:
            copied[key] = _copy_along(copied[key], continuing, depth + 1)
    return cast(_T, copied)
