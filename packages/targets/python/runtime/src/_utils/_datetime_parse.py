"""
Date and datetime parsing that behaves like Pydantic v1's `datetime_parse` module
(https://github.com/pydantic/pydantic/blob/main/pydantic/v1/datetime_parse.py), minus its
Pydantic-specific error types, so the SDK parses the same way under Pydantic v2.
"""

from __future__ import annotations

import re
from typing import Dict, Union, Optional
from datetime import date, datetime, timezone, timedelta

from .._types import StrBytesIntFloat

_DATE_PATTERN = r"(?P<year>\d{4})-(?P<month>\d{1,2})-(?P<day>\d{1,2})"
_TIME_PATTERN = (
    r"(?P<hour>\d{1,2}):(?P<minute>\d{1,2})"
    r"(?::(?P<second>\d{1,2})(?:\.(?P<microsecond>\d{1,6})\d{0,6})?)?"
    r"(?P<tzinfo>Z|[+-]\d{2}(?::?\d{2})?)?$"
)

date_re = re.compile(_DATE_PATTERN + "$")
datetime_re = re.compile(_DATE_PATTERN + "[T ]" + _TIME_PATTERN)

EPOCH = datetime(1970, 1, 1)
# A timestamp above this many seconds (the year 2603) is read as milliseconds; in milliseconds it is
# August 1970.
MS_WATERSHED = int(2e10)
# A little past `datetime.max` expressed in nanoseconds since the epoch.
MAX_NUMBER = int(3e20)


def _to_number(value: StrBytesIntFloat, expected: str) -> Union[None, int, float]:
    """The value as a number, `None` when it is text that is not one."""
    if isinstance(value, (int, float)):
        return value
    try:
        return float(value)
    except ValueError:
        return None
    except TypeError:
        raise TypeError(f"invalid type; expected {expected}, string, bytes, int or float") from None


def _from_timestamp(seconds: Union[int, float]) -> datetime:
    """A UTC datetime for a Unix timestamp in seconds, milliseconds or a finer unit."""
    if seconds > MAX_NUMBER:
        return datetime.max
    if seconds < -MAX_NUMBER:
        return datetime.min

    # Each division by 1000 moves one unit up: nanoseconds, microseconds, milliseconds, seconds.
    while abs(seconds) > MS_WATERSHED:
        seconds /= 1000
    return (EPOCH + timedelta(seconds=seconds)).replace(tzinfo=timezone.utc)


def _to_timezone(offset: Optional[str]) -> Union[None, timezone]:
    """`Z`, `±HH`, `±HHMM` or `±HH:MM` as a fixed-offset timezone; `None` for no offset."""
    if offset is None:
        return None
    if offset == "Z":
        return timezone.utc

    minutes = int(offset[1:3]) * 60
    if len(offset) > 3:
        minutes += int(offset[-2:])
    return timezone(timedelta(minutes=-minutes if offset.startswith("-") else minutes))


def _as_text(value: Union[str, bytes]) -> str:
    return value.decode() if isinstance(value, bytes) else value


def parse_datetime(value: Union[datetime, StrBytesIntFloat]) -> datetime:
    """
    Parse a datetime/int/float/string and return a datetime.datetime.

    A number, or text that reads as one, is a Unix timestamp. Text is otherwise an ISO 8601 date and
    time; an offset in it gives a timezone with that fixed offset from UTC.

    Raise ValueError if the input is well formatted but not a valid datetime.
    Raise ValueError if the input isn't well formatted.
    """
    if isinstance(value, datetime):
        return value

    timestamp = _to_number(value, "datetime")
    if timestamp is not None:
        return _from_timestamp(timestamp)

    assert not isinstance(value, (float, int))
    found = datetime_re.match(_as_text(value))
    if found is None:
        raise ValueError("invalid datetime format")

    parts = found.groupdict()
    tzinfo = _to_timezone(parts.pop("tzinfo"))
    if parts["microsecond"]:
        # A fraction of under six digits is padded on the right: ".5" is 500000 microseconds.
        parts["microsecond"] = parts["microsecond"].ljust(6, "0")
    fields: Dict[str, Union[None, int, timezone]] = {key: int(text) for key, text in parts.items() if text is not None}
    fields["tzinfo"] = tzinfo
    return datetime(**fields)  # type: ignore


def parse_date(value: Union[date, StrBytesIntFloat]) -> date:
    """
    Parse a date/int/float/string and return a datetime.date.

    A datetime gives its date; a number, or text that reads as one, is a Unix timestamp.

    Raise ValueError if the input is well formatted but not a valid date.
    Raise ValueError if the input isn't well formatted.
    """
    if isinstance(value, datetime):
        return value.date()
    if isinstance(value, date):
        return value

    timestamp = _to_number(value, "date")
    if timestamp is not None:
        return _from_timestamp(timestamp).date()

    assert not isinstance(value, (float, int))
    found = date_re.match(_as_text(value))
    if found is None:
        raise ValueError("invalid date format")

    try:
        return date(**{key: int(text) for key, text in found.groupdict().items()})
    except ValueError:
        raise ValueError("invalid date format") from None
