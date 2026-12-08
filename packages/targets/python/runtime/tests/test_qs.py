from __future__ import annotations

from urllib.parse import unquote

import pytest

from _stainlex_pkg._qs import Querystring, stringify, stringify_items


def test_class_defaults_are_repeat_arrays_and_bracket_nesting() -> None:
    querystring = Querystring()

    assert querystring.array_format == "repeat"
    assert querystring.nested_format == "brackets"
    assert unquote(stringify({"a": [1, 2]})) == "a=1&a=2"


@pytest.mark.parametrize(
    ("array_format", "expected"),
    [
        ("repeat", "a=1&a=2"),
        ("comma", "a=1,2"),
        ("brackets", "a[]=1&a[]=2"),
        ("indices", "a[0]=1&a[1]=2"),
    ],
)
def test_each_array_format(array_format: str, expected: str) -> None:
    assert unquote(Querystring(array_format=array_format).stringify({"a": [1, 2]})) == expected  # type: ignore[arg-type]
    assert unquote(stringify({"a": [1, 2]}, array_format=array_format)) == expected  # type: ignore[arg-type]


def test_nested_mapping_uses_brackets_or_dots() -> None:
    assert unquote(stringify({"a": {"b": 1}})) == "a[b]=1"
    assert unquote(stringify({"a": {"b": {"c": True}}}, nested_format="dots")) == "a.b.c=true"
    assert unquote(Querystring(nested_format="dots").stringify({"a": {"b": 1}})) == "a.b=1"


def test_primitives_and_empty_values() -> None:
    assert stringify({}) == ""
    assert stringify({"a": None, "b": "", "c": {}}) == ""
    assert stringify({"a": True, "b": False, "c": 1.5}) == "a=true&b=false&c=1.5"
    assert stringify_items({"a": ["x", None, "y"]}, array_format="comma") == [("a", "x,y")]


def test_lists_inside_mappings_and_mappings_inside_lists() -> None:
    assert unquote(stringify({"a": {"b": [1, 2]}}, array_format="brackets")) == "a[b][]=1&a[b][]=2"
    assert unquote(stringify({"a": [{"b": 1}, {"b": 2}]}, array_format="indices")) == "a[0][b]=1&a[1][b]=2"
    assert unquote(stringify({"a": [[1, 2], 3]}, array_format="brackets")) == "a[][]=1&a[][]=2&a[]=3"


def test_the_output_is_url_encoded() -> None:
    assert stringify({"a": [1, 2]}, array_format="brackets") == "a%5B%5D=1&a%5B%5D=2"
    assert stringify({"a": [1, 2]}, array_format="comma") == "a=1%2C2"


def test_an_unknown_array_format_raises() -> None:
    with pytest.raises(
        NotImplementedError, match="Unknown array_format value: bogus, choose from comma, repeat, indices, brackets"
    ):
        stringify({"a": [1]}, array_format="bogus")  # type: ignore[arg-type]


def test_parse_reads_a_query_back() -> None:
    assert Querystring().parse("a=1&a=2&b=x") == {"a": ["1", "2"], "b": ["x"]}
