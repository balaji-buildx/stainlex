from __future__ import annotations

import inspect
import pkgutil
import importlib
from typing import Any, Callable, Iterator, get_args, get_type_hints

import httpx

import _stainlex_pkg
import _stainlex_pkg.resources
from _stainlex_pkg._types import NotGiven
from _stainlex_pkg._base_client import SyncAPIClient, make_request_options

# What every `timeout` argument accepts, as O spells it: `float | httpx.Timeout | None | NotGiven`.
_ACCEPTED = {float, httpx.Timeout, type(None), NotGiven}


def _resource_methods() -> Iterator[Callable[..., Any]]:
    """Every public method of every generated resource class that takes a `timeout`."""
    for module_info in pkgutil.walk_packages(_stainlex_pkg.resources.__path__, "_stainlex_pkg.resources."):
        module = importlib.import_module(module_info.name)
        for _, cls in inspect.getmembers(module, inspect.isclass):
            if cls.__module__ != module.__name__:
                continue
            for name, method in inspect.getmembers(cls, inspect.isfunction):
                if not name.startswith("_") and "timeout" in inspect.signature(method).parameters:
                    yield method


def _timeout_members(function: Callable[..., Any]) -> set[Any]:
    return set(get_args(get_type_hints(function)["timeout"]))


def test_every_timeout_argument_accepts_a_float_an_httpx_timeout_none_or_not_given() -> None:
    functions = [make_request_options, SyncAPIClient.__init__, _stainlex_pkg.Client.__init__, *_resource_methods()]

    assert len(functions) > 3
    for function in functions:
        assert _timeout_members(function) == _ACCEPTED, function.__qualname__


def test_a_float_timeout_reaches_the_request_options() -> None:
    assert make_request_options(timeout=5.0) == {"timeout": 5.0}
    assert make_request_options(timeout=None) == {"timeout": None}
    assert make_request_options() == {}
