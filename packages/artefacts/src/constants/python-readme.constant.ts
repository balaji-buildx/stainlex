/** The class-name prefix of the async client (`I _client.py:242@12b6674`, `O __init__.py@b90fe1f`). */
export const pythonAsyncClientPrefix = 'Async';

/**
 * The Python version the README names when the config sets no `python_version_range`: the stock
 * `requires-python` of the observed SDKs (`O README.md:5,357@b90fe1f`, `I README.md:6,442@12b6674`).
 */
export const defaultPythonVersion = '3.9';

/** The lowest Python minor a `python_version_range` of the form `>= 3.N` admits. */
export const pythonLowerBoundPattern = />=\s*3\.(\d+)/;

/** A response property that reads as `.name`. */
export const pythonIdentifierPattern = /^[A-Za-z_]\w*$/;

/** The variable the raw-response example keeps the parsed object in when the slot's `assign_to` names none. */
export const defaultParsedResultName = 'result';

/** The indent of a Python block: a call's arguments, a function or loop body. */
export const pythonIndent = '    ';

/** One minute in milliseconds, the unit `O README.md:170@b90fe1f` words the default timeout in. */
export const millisecondsPerMinute = 60_000;

/** One second in milliseconds. */
export const millisecondsPerSecond = 1000;
