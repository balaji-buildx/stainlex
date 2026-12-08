from __future__ import annotations

from typing import Any

import pytest

from _stainlex_pkg._files import to_httpx_files, async_to_httpx_files


def test_a_path_is_read_into_a_name_and_bytes(tmp_path: Any) -> None:
    path = tmp_path / "card.txt"
    path.write_bytes(b"hello")

    assert to_httpx_files({"file": path}) == {"file": ("card.txt", b"hello")}
    assert to_httpx_files([("file", b"raw")]) == [("file", b"raw")]
    assert to_httpx_files(None) is None


def test_a_tuple_is_passed_on_as_it_is(tmp_path: Any) -> None:
    path = tmp_path / "card.txt"
    path.write_bytes(b"hello")

    assert to_httpx_files({"file": ("name.txt", path)}) == {"file": ("name.txt", path)}


def test_unexpected_inputs_raise() -> None:
    with pytest.raises(TypeError, match="Unexpected file type input <class 'int'>, expected mapping or sequence"):
        to_httpx_files(1)  # type: ignore[arg-type]
    with pytest.raises(TypeError, match="Expected file types input to be a FileContent type or to be a tuple"):
        to_httpx_files({"file": 1})  # type: ignore[dict-item]


async def test_the_async_form_reads_paths(tmp_path: Any) -> None:
    path = tmp_path / "card.txt"
    path.write_bytes(b"hello")

    assert await async_to_httpx_files({"file": path}) == {"file": ("card.txt", b"hello")}
    assert await async_to_httpx_files(None) is None
