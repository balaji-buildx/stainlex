from __future__ import annotations

import inspect
from typing import Any, Callable


def function_has_argument(func: Callable[..., Any], arg_name: str) -> bool:
    """Whether the function declares a parameter with the given name."""
    return arg_name in inspect.signature(func).parameters


def assert_signatures_in_sync(
    source_func: Callable[..., Any],
    check_func: Callable[..., Any],
    *,
    exclude_params: set[str] = set(),
) -> None:
    """Fail unless `check_func` declares every parameter of `source_func`, with the same annotation.

    Parameters named in `exclude_params` are not compared.
    """
    checked = inspect.signature(check_func).parameters
    errors: list[str] = []

    for name, expected in inspect.signature(source_func).parameters.items():
        if name in exclude_params:
            continue
        actual = checked.get(name)
        if not actual:
            errors.append(f"the `{name}` param is missing")
        elif actual.annotation != expected.annotation:
            errors.append(
                f"types for the `{name}` param are do not match; source={repr(expected.annotation)} checking={repr(actual.annotation)}"
            )

    if errors:
        raise AssertionError(f"{len(errors)} errors encountered when comparing signatures:\n\n" + "\n\n".join(errors))
