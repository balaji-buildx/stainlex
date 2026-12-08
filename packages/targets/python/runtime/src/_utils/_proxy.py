from __future__ import annotations

from abc import ABC, abstractmethod
from typing import Generic, TypeVar, Iterable, cast
from typing_extensions import override

T = TypeVar("T")


class LazyProxy(Generic[T], ABC):
    """Stands in for an object that is only built, by `__load__`, when it is first used.

    Attribute access, `repr`, `str`, `dir` and `isinstance` checks are all answered by the loaded
    object.
    """

    # A proxy that loads another proxy answers for itself rather than forwarding, so a catch-all
    # proxy can be chained (`proxy.foo.bar.baz`) without loading anything.

    def __getattr__(self, attr: str) -> object:
        proxied = self.__get_proxied__()
        return proxied if isinstance(proxied, LazyProxy) else getattr(proxied, attr)  # pyright: ignore

    @override
    def __repr__(self) -> str:
        proxied = self.__get_proxied__()
        return proxied.__class__.__name__ if isinstance(proxied, LazyProxy) else repr(proxied)

    @override
    def __str__(self) -> str:
        proxied = self.__get_proxied__()
        return proxied.__class__.__name__ if isinstance(proxied, LazyProxy) else str(proxied)

    @override
    def __dir__(self) -> Iterable[str]:
        proxied = self.__get_proxied__()
        return [] if isinstance(proxied, LazyProxy) else proxied.__dir__()

    @property  # type: ignore
    @override
    def __class__(self) -> type:  # pyright: ignore
        # Reporting the loaded object's class is what makes `isinstance(proxy, Loaded)` true. A load
        # that fails reports the proxy's own class instead of raising.
        try:
            proxied = self.__get_proxied__()
        except Exception:
            return type(self)
        return type(proxied) if issubclass(type(proxied), LazyProxy) else proxied.__class__

    def __get_proxied__(self) -> T:
        return self.__load__()

    def __as_proxied__(self) -> T:
        """This proxy, typed as the object it loads."""
        return cast(T, self)

    @abstractmethod
    def __load__(self) -> T: ...
