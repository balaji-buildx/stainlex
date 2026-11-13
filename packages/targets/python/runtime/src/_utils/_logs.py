import os
import logging

logger: logging.Logger = logging.getLogger("_stainlex_pkg")
httpx_logger: logging.Logger = logging.getLogger("httpx")

# The level each accepted value of the environment variable turns on.
_LEVELS = {"debug": logging.DEBUG, "info": logging.INFO}


def _basic_config() -> None:
    # A line reads like: [2023-10-05 14:12:26 - _stainlex_pkg._base_client:818 - DEBUG] HTTP Request: GET ...
    logging.basicConfig(
        format="[%(asctime)s - %(name)s:%(lineno)d - %(levelname)s] %(message)s",
        datefmt="%Y-%m-%d %H:%M:%S",
    )


def setup_logging() -> None:
    level = _LEVELS.get(os.environ.get("STAINLEX_ENV_PREFIX_LOG") or "")
    if level is None:
        return

    _basic_config()
    logger.setLevel(level)
    httpx_logger.setLevel(level)
