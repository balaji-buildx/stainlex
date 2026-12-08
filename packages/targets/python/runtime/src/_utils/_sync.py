from __future__ import annotations

import asyncio
import functools
from typing import TypeVar, Callable, Awaitable
from typing_extensions import ParamSpec

import anyio
import sniffio
import anyio.to_thread

T_Retval = TypeVar("T_Retval")
T_ParamSpec = ParamSpec("T_ParamSpec")


async def to_thread(
    func: Callable[T_ParamSpec, T_Retval], /, *args: T_ParamSpec.args, **kwargs: T_ParamSpec.kwargs
) -> T_Retval:
    """Run a blocking call in a worker thread: asyncio's own under asyncio, anyio's under any other loop."""
    if sniffio.current_async_library() != "asyncio":
        return await anyio.to_thread.run_sync(functools.partial(func, *args, **kwargs))
    return await asyncio.to_thread(func, *args, **kwargs)


def asyncify(function: Callable[T_ParamSpec, T_Retval]) -> Callable[T_ParamSpec, Awaitable[T_Retval]]:
    """
    Turn a blocking function into an async one with the same parameters.

    The async function runs the original in a worker thread and returns its result:

    ```python
    def blocking_func(arg1, arg2, kwarg1=None):
        # blocking code
        return result


    result = await asyncify(blocking_func)(arg1, arg2, kwarg1=value1)
    ```
    """

    async def wrapper(*args: T_ParamSpec.args, **kwargs: T_ParamSpec.kwargs) -> T_Retval:
        return await to_thread(function, *args, **kwargs)

    return wrapper
