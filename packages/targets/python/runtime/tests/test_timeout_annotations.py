from __future__ import annotations

import inspect
import builtins
import pkgutil
import importlib
from typing import Any, Dict, Callable, Iterator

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


def _resolve_member(name: str, namespace: Dict[str, Any]) -> Any:
    """One member of a union as written, such as `httpx.Timeout`, looked up in the function's module or builtins."""
    if name == "None":
        return type(None)
    head, *attributes = name.split(".")
    value = namespace[head] if head in namespace else getattr(builtins, head)
    for attribute in attributes:
        value = getattr(value, attribute)
    return value


def _timeout_members(function: Callable[..., Any]) -> set[Any]:
    """The members of a `timeout` annotation, read as written and never evaluated as a whole.

    O writes the annotation in PEP 604 form under `from __future__ import annotations`
    (`_client.py:123`, `resources/agencies_with_coverage.py:50`) and still declares Python 3.9, which
    cannot evaluate `X | None`: nothing evaluates a signature's annotations at run time, and O's own
    signature test reads `inspect.signature` without evaluating (`tests/test_client.py:235-239`). So
    each member is looked up on its own.
    """
    annotation = inspect.signature(function).parameters["timeout"].annotation
    assert isinstance(annotation, str), function.__qualname__
    return {_resolve_member(member.strip(), function.__globals__) for member in annotation.split("|")}


def test_every_timeout_argument_accepts_a_float_an_httpx_timeout_none_or_not_given() -> None:
    functions = [make_request_options, SyncAPIClient.__init__, _stainlex_pkg.Client.__init__, *_resource_methods()]

    assert len(functions) > 3
    for function in functions:
        assert _timeout_members(function) == _ACCEPTED, function.__qualname__


def test_a_float_timeout_reaches_the_request_options() -> None:
    assert make_request_options(timeout=5.0) == {"timeout": 5.0}
    assert make_request_options(timeout=None) == {"timeout": None}
    assert make_request_options() == {}
