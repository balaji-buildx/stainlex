from __future__ import annotations

from typing import Any, Dict, List, Union, Generic, TypeVar, Iterable, Optional
from datetime import date, datetime, timezone, timedelta
from typing_extensions import Required, Annotated, TypedDict

import pytest

from _stainlex_pkg._files import deepcopy_with_paths
from _stainlex_pkg._types import NOT_GIVEN, omit, not_given
from _stainlex_pkg._utils import (
    LazyProxy,
    PropertyInfo,
    json_safe,
    transform,
    parse_date,
    path_template,
    extract_files,
    required_args,
    parse_datetime,
    maybe_transform,
    strip_not_given,
    get_required_header,
    async_maybe_transform,
    extract_type_var_from_base,
)

T = TypeVar("T")


class TestPathTemplate:
    def test_path_values_are_percent_encoded(self) -> None:
        assert path_template("/cards/{card_id}", card_id="a b/c") == "/cards/a%20b%2Fc"
        assert path_template("/cards/{card_id}", card_id="a:b@c!$&'()*+,;=") == "/cards/a:b@c!$&'()*+,;="
        assert path_template("/cards/{card_id}", card_id="é%?#") == "/cards/%C3%A9%25%3F%23"

    def test_query_and_fragment_have_their_own_safe_sets(self) -> None:
        assert path_template("/x?q={q}#{f}", q="a&b=c/d?", f="a&b/c?#") == "/x?q=a%26b%3Dc/d?#a&b/c?%23"

    def test_none_and_booleans(self) -> None:
        assert path_template("/{a}/{b}/{c}", a=None, b=True, c=False) == "/null/true/false"
        assert path_template("/{n}", n=12) == "/12"

    @pytest.mark.parametrize("value", [".", ".."])
    def test_dot_segment_values_are_refused(self, value: str) -> None:
        with pytest.raises(ValueError, match="contains dot-segment"):
            path_template("/files/{name}/x", name=value)

    @pytest.mark.parametrize("segment", ["%2e", "%2E%2e", ".."])
    def test_dot_segments_in_the_template_are_refused(self, segment: str) -> None:
        with pytest.raises(ValueError, match="contains dot-segment"):
            path_template("/files/" + segment + "/x")

    def test_a_percent_in_a_value_is_encoded_so_it_is_no_dot_segment(self) -> None:
        assert path_template("/files/{name}", name="%2e") == "/files/%252e"

    def test_dot_segments_built_from_placeholders_are_refused(self) -> None:
        with pytest.raises(
            ValueError, match=r"Constructed path '/a/\.\./b' contains dot-segment '\.\.' which is not allowed"
        ):
            path_template("/a/{x}{y}/b", x=".", y=".")

    def test_a_dot_inside_a_segment_is_kept(self) -> None:
        assert path_template("/{x}", x=".a") == "/.a"

    def test_a_missing_placeholder_raises(self) -> None:
        with pytest.raises(KeyError, match="a value for placeholder {id} was not provided"):
            path_template("/cards/{id}")


class Inner(TypedDict, total=False):
    foo_bar: Annotated[str, PropertyInfo(alias="fooBar")]


class Outer(TypedDict, total=False):
    items: Iterable[Inner]
    by_key: Dict[str, Inner]
    either: Union[Inner, int]


class Params(TypedDict, total=False):
    card_id: Required[Annotated[str, PropertyInfo(alias="cardID")]]
    created: Annotated[datetime, PropertyInfo(format="iso8601")]
    day: Annotated[date, PropertyInfo(format="custom", format_template="%Y/%m/%d")]
    tags: List[str]
    other: Optional[str]
    data: Annotated[Any, PropertyInfo(format="base64")]


class TestTransform:
    def test_alias_formats_and_omitted_keys(self) -> None:
        moment = datetime(2026, 1, 2, 3, 4, 5, tzinfo=timezone.utc)
        assert transform(
            {"card_id": "c1", "created": moment, "day": date(2026, 1, 2), "tags": ["x"], "other": not_given, "free": 1},
            Params,
        ) == {"cardID": "c1", "created": "2026-01-02T03:04:05+00:00", "day": "2026/01/02", "tags": ["x"], "free": 1}

    def test_nested_lists_dicts_and_unions(self) -> None:
        assert transform(
            {"items": ({"foo_bar": "a"},), "by_key": {"k": {"foo_bar": "b"}}, "either": {"foo_bar": "c"}}, Outer
        ) == {"items": [{"fooBar": "a"}], "by_key": {"k": {"fooBar": "b"}}, "either": {"fooBar": "c"}}

    def test_base64_reads_bytes(self, tmp_path: Any) -> None:
        path = tmp_path / "f.bin"
        path.write_bytes(b"hello")
        assert transform({"card_id": "c", "data": path}, Params) == {"cardID": "c", "data": "aGVsbG8="}

    def test_maybe_transform_passes_none_through(self) -> None:
        assert maybe_transform(None, Params) is None

    async def test_the_async_form_matches(self, tmp_path: Any) -> None:
        path = tmp_path / "f.bin"
        path.write_bytes(b"hello")
        assert await async_maybe_transform({"card_id": "c", "data": path}, Params) == {
            "cardID": "c",
            "data": "aGVsbG8=",
        }
        assert await async_maybe_transform({"items": [{"foo_bar": "a"}]}, Outer) == {"items": [{"fooBar": "a"}]}
        assert await async_maybe_transform(None, Params) is None

    def test_property_info_repr(self) -> None:
        assert (
            repr(PropertyInfo(alias="a"))
            == "PropertyInfo(alias='a', format=None, format_template='None', discriminator='None')"
        )


class TestExtractFiles:
    def test_brackets_by_default_and_removes_the_files(self) -> None:
        query: Dict[str, object] = {"foo": {"files": [b"a", b"b"], "keep": 1}}
        assert extract_files(query, paths=[["foo", "files", "<array>"]]) == [
            ("foo[files][]", b"a"),
            ("foo[files][]", b"b"),
        ]
        assert query == {"foo": {"keep": 1}}

    @pytest.mark.parametrize(
        ("array_format", "keys"),
        [
            ("brackets", ["docs[][file]", "docs[][file]"]),
            ("indices", ["docs[0][file]", "docs[1][file]"]),
            ("repeat", ["docs[file]", "docs[file]"]),
            ("comma", ["docs[file]", "docs[file]"]),
        ],
    )
    def test_array_formats(self, array_format: Any, keys: List[str]) -> None:
        query: Dict[str, object] = {"docs": [{"file": b"a"}, {"file": b"b"}]}
        result = extract_files(query, paths=[["docs", "<array>", "file"]], array_format=array_format)
        assert [key for key, _ in result] == keys

    def test_missing_keys_and_not_given_are_skipped(self) -> None:
        assert extract_files({"a": not_given}, paths=[["a"], ["b"]]) == []

    def test_non_file_content_raises(self) -> None:
        with pytest.raises(RuntimeError, match="Expected entry at `a` to be bytes"):
            extract_files({"a": 1}, paths=[["a"]])


def test_deepcopy_with_paths_copies_only_the_containers_on_a_path() -> None:
    off_path: Dict[str, object] = {"baz": {}}
    source: Dict[str, Any] = {"foo": {"bar": off_path, "files": {"file": b"x"}}, "list": [{"f": 1}]}
    copied = deepcopy_with_paths(source, [["foo", "files", "file"], ["list", "<array>", "f"]])
    assert copied == source
    assert copied is not source
    assert copied["foo"] is not source["foo"]
    assert copied["foo"]["files"] is not source["foo"]["files"]
    assert copied["foo"]["bar"] is off_path
    assert copied["list"] is not source["list"]
    assert deepcopy_with_paths(source, []) is source
    assert deepcopy_with_paths(source, [["missing", "x"]])["foo"] is source["foo"]


class TestSmallHelpers:
    def test_required_args(self) -> None:
        @required_args(["a"], ["b", "c"])
        def either(*, a: Optional[int] = None, b: Optional[int] = None, c: Optional[int] = None) -> int:  # noqa: ARG001
            return 1

        @required_args(["a"])
        def one(a: Optional[int] = None) -> int:  # noqa: ARG001
            return 2

        assert either(a=1) == 1
        assert either(b=1, c=2) == 1
        assert one(1) == 2
        with pytest.raises(
            TypeError, match=r"Missing required arguments; Expected either \('a'\) or \('b' and 'c'\) arguments to be given"
        ):
            either(b=1)
        with pytest.raises(TypeError, match="Missing required argument: 'a'"):
            one()
        with pytest.raises(TypeError, match=r"one\(\) takes 1 argument\(s\) but 2 were given"):
            one(1, 2)  # type: ignore[call-arg]

    def test_strip_not_given_and_json_safe(self) -> None:
        assert strip_not_given({"a": 1, "b": NOT_GIVEN, "c": omit}) == {"a": 1, "c": omit}
        assert strip_not_given(None) is None
        assert json_safe({"d": date(2026, 1, 2), "l": (1, 2)}) == {"d": "2026-01-02", "l": [1, 2]}

    def test_get_required_header(self) -> None:
        assert get_required_header({"Stainless-Event-Id": "x"}, "stainless-event-id") == "x"
        with pytest.raises(ValueError, match="Could not find webhook-id header"):
            get_required_header({}, "webhook-id")

    def test_parse_datetime_and_date(self) -> None:
        assert parse_datetime("2026-01-02T03:04:05.12+01:30") == datetime(
            2026, 1, 2, 3, 4, 5, 120000, tzinfo=timezone(timedelta(minutes=90))
        )
        assert parse_datetime("2026-01-02 03:04Z") == datetime(2026, 1, 2, 3, 4, tzinfo=timezone.utc)
        assert parse_datetime("2026-01-02T03:04:05-0230") == datetime(
            2026, 1, 2, 3, 4, 5, tzinfo=timezone(-timedelta(minutes=150))
        )
        assert parse_datetime(0) == datetime(1970, 1, 1, tzinfo=timezone.utc)
        assert parse_datetime(1_700_000_000_000) == datetime(2023, 11, 14, 22, 13, 20, tzinfo=timezone.utc)
        assert parse_datetime(1e30) == datetime.max
        assert parse_date("2026-01-02") == date(2026, 1, 2)
        assert parse_date(b"2026-1-2") == date(2026, 1, 2)
        assert parse_date(datetime(2026, 1, 2, 5)) == date(2026, 1, 2)
        with pytest.raises(ValueError, match="invalid datetime format"):
            parse_datetime("nope")
        with pytest.raises(ValueError, match="invalid date format"):
            parse_date("2026-02-30")
        with pytest.raises(TypeError, match="invalid type; expected date, string, bytes, int or float"):
            parse_date([])  # type: ignore[arg-type]

    def test_lazy_proxy_forwards(self) -> None:
        class Proxy(LazyProxy[List[int]]):
            def __load__(self) -> List[int]:
                return [1, 2]

        proxy = Proxy()
        assert repr(proxy) == "[1, 2]"
        assert str(proxy) == "[1, 2]"
        assert proxy.count(1) == 1  # type: ignore[attr-defined]
        assert isinstance(proxy, list)

    def test_extract_type_var_from_base(self) -> None:
        class Base(Generic[T]): ...

        class Concrete(Base[bytes]): ...

        class Again(Base[T]): ...

        assert extract_type_var_from_base(Base[int], generic_bases=(Base,), index=0) is int
        assert extract_type_var_from_base(Concrete, generic_bases=(Base,), index=0) is bytes
        assert extract_type_var_from_base(Again[str], generic_bases=(Base,), index=0) is str
