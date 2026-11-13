from __future__ import annotations

from typing import Any, List, Tuple, Union, Mapping, TypeVar, Sequence
from urllib.parse import parse_qs, urlencode
from typing_extensions import get_args

from ._types import NotGiven, ArrayFormat, NestedFormat, not_given
from ._utils import flatten

_T = TypeVar("_T")

PrimitiveData = Union[str, int, float, bool, None]
# Recursive in truth (a list, tuple or mapping of `Data`), which pyright cannot express here:
# https://github.com/microsoft/pyright/issues/3555
Data = Union[PrimitiveData, List[Any], Tuple[Any], "Mapping[str, Any]"]
Params = Mapping[str, Data]


class Querystring:
    """Serialises request parameters to a query string.

    `array_format` says how a list is spelt and `nested_format` how a mapping is; a call can override
    either.
    """

    array_format: ArrayFormat
    nested_format: NestedFormat

    def __init__(
        self,
        *,
        array_format: ArrayFormat = "repeat",
        nested_format: NestedFormat = "brackets",
    ) -> None:
        self.array_format = array_format
        self.nested_format = nested_format

    def parse(self, query: str) -> Mapping[str, object]:
        # Reads the standard form only; the array and nested formats above are not undone.
        return parse_qs(query)

    def stringify(
        self,
        params: Params,
        *,
        array_format: ArrayFormat | NotGiven = not_given,
        nested_format: NestedFormat | NotGiven = not_given,
    ) -> str:
        return urlencode(self.stringify_items(params, array_format=array_format, nested_format=nested_format))

    def stringify_items(
        self,
        params: Params,
        *,
        array_format: ArrayFormat | NotGiven = not_given,
        nested_format: NestedFormat | NotGiven = not_given,
    ) -> list[tuple[str, str]]:
        opts = Options(qs=self, array_format=array_format, nested_format=nested_format)
        return flatten([self._stringify_item(key, value, opts) for key, value in params.items()])

    def _stringify_item(
        self,
        key: str,
        value: Data,
        opts: Options,
    ) -> list[tuple[str, str]]:
        if isinstance(value, Mapping):
            return self._stringify_mapping(key, value, opts)
        if isinstance(value, (list, tuple)):
            return self._stringify_array(key, value, opts)

        text = self._primitive_value_to_str(value)
        # `None` and the empty string send no pair at all.
        return [(key, text)] if text else []

    def _stringify_mapping(self, key: str, value: Mapping[str, Any], opts: Options) -> list[tuple[str, str]]:
        """Each entry under `key.sub` (dots) or `key[sub]` (brackets)."""
        pairs: list[tuple[str, str]] = []
        for subkey, subvalue in value.items():
            nested_key = f"{key}.{subkey}" if opts.nested_format == "dots" else f"{key}[{subkey}]"
            pairs.extend(self._stringify_item(nested_key, subvalue, opts))
        return pairs

    def _stringify_array(self, key: str, value: Sequence[Any], opts: Options) -> list[tuple[str, str]]:
        """The list as `key=a,b` (comma), `key=a&key=b` (repeat), `key[0]=a` (indices) or `key[]=a` (brackets)."""
        array_format = opts.array_format
        if array_format == "comma":
            # One pair; `None` entries are left out of the joined text.
            return [(key, ",".join(self._primitive_value_to_str(item) for item in value if item is not None))]
        if array_format == "repeat":
            item_keys = [key] * len(value)
        elif array_format == "brackets":
            item_keys = [f"{key}[]"] * len(value)
        elif array_format == "indices":
            item_keys = [f"{key}[{position}]" for position in range(len(value))]
        else:
            raise NotImplementedError(
                f"Unknown array_format value: {array_format}, choose from {', '.join(get_args(ArrayFormat))}"
            )
        return flatten([self._stringify_item(item_key, item, opts) for item_key, item in zip(item_keys, value)])

    def _primitive_value_to_str(self, value: PrimitiveData) -> str:
        # Booleans as JSON spells them and `None` as nothing, as httpx writes query values.
        if value is None:
            return ""
        if isinstance(value, bool):
            return "true" if value else "false"
        return str(value)


_qs = Querystring()
parse = _qs.parse
stringify = _qs.stringify
stringify_items = _qs.stringify_items


class Options:
    """The formats one call uses: those it was given, else its `Querystring`'s."""

    array_format: ArrayFormat
    nested_format: NestedFormat

    def __init__(
        self,
        qs: Querystring = _qs,
        *,
        array_format: ArrayFormat | NotGiven = not_given,
        nested_format: NestedFormat | NotGiven = not_given,
    ) -> None:
        self.array_format = qs.array_format if isinstance(array_format, NotGiven) else array_format
        self.nested_format = qs.nested_format if isinstance(nested_format, NotGiven) else nested_format
