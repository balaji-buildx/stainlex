import { renderMockTestPreludeLines } from '@stainlex/writer-kit';

/**
 * `scripts/test` after the opening, up to the test runs: the mock prelude every target shares
 * (`renderMockTestPreludeLines`), then `DEFER_PYDANTIC_BUILD` set off so the models build eagerly under
 * test (`O scripts/test:7-61@b90fe1f`, `A scripts/test:55@40155da`).
 *
 * @param validatorFlags - the Steady validator flags the error message shows.
 * @returns the lines.
 */
export const renderTestPreludeLines = (validatorFlags: string): string[] => [
  ...renderMockTestPreludeLines(validatorFlags),
  'export DEFER_PYDANTIC_BUILD=false',
  '',
];

/**
 * The Rye form of the test runs: pytest under Pydantic 2, then the nox session that reinstalls
 * Pydantic 1 (`O scripts/test:63-67@b90fe1f`). The session is in `noxfile.py`.
 */
export const ryeTestRunLines: readonly string[] = [
  'echo "==> Running tests"',
  'rye run pytest "$@"',
  '',
  'echo "==> Running Pydantic v1 tests"',
  'rye run nox -s test-pydantic-v1 -- "$@"',
];

/**
 * The newest Python minor Pydantic v1 does not support. The uv test run skips its Pydantic v1 pass on
 * that Python alone (`A scripts/test:60,66-69@40155da`, which hardcodes `>=3.14.0`).
 */
export const pydanticV1UnsupportedMinor = 14;

/**
 * The Pydantic v1 pass of the uv `run_tests`. Under a range whose highest minor is
 * `pydanticV1UnsupportedMinor` or later it is skipped on the highest Python (`A scripts/test:66-70@40155da`);
 * under a lower cap Pydantic v1 supports every bound, so the pass always runs.
 *
 * @param isSkippedOnHighest - whether the highest Python bound is one Pydantic v1 does not support.
 * @returns the lines.
 */
const renderPydanticV1PassLines = (isSkippedOnHighest: boolean): string[] =>
  isSkippedOnHighest
    ? [
        '    # Pydantic v1 does not support the latest Python, so skip its tests there',
        '    if [[ "$UV_PYTHON" != "$PY_VERSION_MAX" ]]; then',
        '        echo "==> Running tests with Pydantic v1"',
        '        uv run --isolated --all-extras --group=pydantic-v1 pytest "$@"',
        '    fi',
      ]
    : [
        '    echo "==> Running tests with Pydantic v1"',
        '    uv run --isolated --all-extras --group=pydantic-v1 pytest "$@"',
      ];

/**
 * The uv form of the test runs: one pass per Python version, each under Pydantic 2 and then 1, with
 * Pydantic 1 skipped on the newest Python when that is one it does not support
 * (`A scripts/test:57-85@40155da`). With `UV_PYTHON` set the script runs once for it. The bounds carry a
 * patch release so uv never picks an alpha, beta or release candidate, as A's comment says (`:57-58`).
 * `A --no-extra=mcp` is A's own extra and is not written.
 *
 * @param minPython - the lowest Python bound, such as `>=3.9.0`.
 * @param maxPython - the highest Python bound, such as `>=3.14.0`.
 * @param isV1SkippedOnMax - whether `maxPython` is a Python Pydantic v1 does not support.
 * @returns the lines.
 */
export const renderUvTestRunLines = (
  minPython: string,
  maxPython: string,
  isV1SkippedOnMax: boolean,
): string[] => [
  '# The bounds name a patch release so that uv does not pick an unstable (alpha, beta, rc) release',
  `PY_VERSION_MIN="${minPython}"`,
  `PY_VERSION_MAX="${maxPython}"`,
  '',
  'function run_tests() {',
  '    echo "==> Running tests with Pydantic v2"',
  '    uv run --isolated --all-extras pytest "$@"',
  '',
  ...renderPydanticV1PassLines(isV1SkippedOnMax),
  '}',
  '',
  '# If UV_PYTHON is already set, run the tests once',
  'if [[ -n "$UV_PYTHON" ]]; then',
  '  run_tests "$@"',
  'else',
  '  # Otherwise run them for the lowest and the highest supported Python',
  '',
  '  echo "==> Running tests for Python $PY_VERSION_MIN"',
  '  UV_PYTHON="$PY_VERSION_MIN" run_tests "$@"',
  '',
  '  echo "==> Running tests for Python $PY_VERSION_MAX"',
  '  UV_PYTHON="$PY_VERSION_MAX" run_tests "$@"',
  'fi',
];
