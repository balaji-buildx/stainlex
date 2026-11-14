/**
 * The mock server `scripts/mock` and `scripts/test` start: Steady at the pinned version. The newest
 * observed edition uses it (`O scripts/mock:33@b90fe1f`), and the design keeps the vintage's mock server in
 * generated output (D103 item 8). Prism is stainlex's own tests' server, never written here.
 */
export const steadyPackage = '@stdy/cli@0.22.1';

/** The command that runs Steady through npm, without installing it (`O scripts/mock:33@b90fe1f`). */
export const steadyCommand = `npm exec --package=${steadyPackage} -- steady`;

/**
 * The four validator flags Steady takes, which the generated tests' requests must satisfy: the SDK's
 * array and object query formats, each given for the query string and for forms (`O scripts/mock:35@b90fe1f`).
 * Both pairs carry the same value in A and O, so one value feeds both. Whether Steady accepts
 * `indices` and `dots` is UNCONFIRMED: no observed SDK uses them.
 *
 * @param arrayFormat - `query_settings.array_format`.
 * @param nestedFormat - `query_settings.nested_format`.
 * @returns the flags, space separated.
 */
export const renderValidatorFlags = (arrayFormat: string, nestedFormat: string): string =>
  [
    `--validator-query-array-format=${arrayFormat}`,
    `--validator-form-array-format=${arrayFormat}`,
    `--validator-query-object-format=${nestedFormat}`,
    `--validator-form-object-format=${nestedFormat}`,
  ].join(' ');

/**
 * `scripts/mock` after the opening: the spec comes from the first argument, else from the
 * `openapi_spec_url` line of `.stats.yml` (`A scripts/mock:7-18@40155da`). Steady runs in the foreground, or
 * with `--daemon` in the background, waiting up to 30 s for its health path (`A scripts/mock:23-52@40155da`,
 * `O scripts/mock:29-60@b90fe1f`). The port is `STAINLESS_MOCK_PORT`, else 4010 (`O scripts/mock:29@b90fe1f`).
 * Three things in O's script are not written, and the omissions are UNCONFIRMED against Stainless's intent: the
 * `--install` branch that only pre-fetches Steady (`O scripts/mock:7-10@b90fe1f`), the
 * `STAINLESS_OPENAPI_SPEC_URL` fallback (`:15-16`) and the embedded, gzipped copy of the spec (`:18-23`). stainlex has
 * no spec URL to embed and `.stats.yml` carries none, so without an argument the script stops and says so. That makes
 * the generated CI `test` job fail until the customer adds `openapi_spec_url` to `.stats.yml` or sets
 * `TEST_API_BASE_URL` (an open item, F22 scripts notes).
 *
 * @param validatorFlags - the Steady validator flags.
 * @returns the lines.
 */
export const renderMockScriptLines = (validatorFlags: string): string[] => [
  'if [[ -n "$1" && "$1" != \'--\'* ]]; then',
  '  URL="$1"',
  '  shift',
  'else',
  `  URL="$(grep 'openapi_spec_url' .stats.yml 2>/dev/null | cut -d' ' -f2)"`,
  'fi',
  '',
  '# Stop here when there is no spec to serve',
  'if [ -z "$URL" ]; then',
  '  echo "Error: No OpenAPI spec path/url provided or found in .stats.yml"',
  '  exit 1',
  'fi',
  '',
  `echo "==> Starting mock server with URL \${URL}"`,
  '',
  `MOCK_PORT="\${STAINLESS_MOCK_PORT:-4010}"`,
  '',
  'if [ "$1" == "--daemon" ]; then',
  '  # Pre-install the package so the download does not eat into the startup timeout',
  `  ${steadyCommand} --version`,
  '',
  `  ${steadyCommand} --host 127.0.0.1 -p "$MOCK_PORT" ${validatorFlags} "$URL" &> .stdy.log &`,
  '',
  '  # Wait for the server to come online via its health endpoint (max 30s)',
  '  echo -n "Waiting for server"',
  '  attempts=0',
  '  while ! curl --silent --fail "http://127.0.0.1:$MOCK_PORT/_x-steady/health" >/dev/null 2>&1; do',
  '    if ! kill -0 $! 2>/dev/null; then',
  '      echo',
  '      cat .stdy.log',
  '      exit 1',
  '    fi',
  '    attempts=$((attempts + 1))',
  '    if [ "$attempts" -ge 300 ]; then',
  '      echo',
  '      echo "Timed out waiting for Steady server to start"',
  '      cat .stdy.log',
  '      exit 1',
  '    fi',
  '    echo -n "."',
  '    sleep 0.1',
  '  done',
  '',
  '  echo',
  'else',
  `  ${steadyCommand} --host 127.0.0.1 -p "$MOCK_PORT" ${validatorFlags} "$URL"`,
  'fi',
];

/**
 * `scripts/test` after the opening, up to the test runs: start the mock unless `TEST_API_BASE_URL` points
 * at a server or one already answers, say so when none does, and set `DEFER_PYDANTIC_BUILD` off so the
 * models build eagerly under test (`O scripts/test:7-61@b90fe1f`, `A scripts/test:55@40155da`). The mock
 * is started through `bash`: stainlex's output carries no executable bit, so `./scripts/mock` would not run.
 *
 * @param validatorFlags - the Steady validator flags the error message shows.
 * @returns the lines.
 */
export const renderTestPreludeLines = (validatorFlags: string): string[] => [
  "RED='\\033[0;31m'",
  "GREEN='\\033[0;32m'",
  "YELLOW='\\033[0;33m'",
  "NC='\\033[0m' # No Color",
  '',
  `MOCK_PORT="\${STAINLESS_MOCK_PORT:-4010}"`,
  '',
  'function steady_is_running() {',
  '  curl --silent "http://127.0.0.1:$MOCK_PORT/_x-steady/health" >/dev/null 2>&1',
  '}',
  '',
  'kill_server_on_port() {',
  '  pids=$(lsof -t -i tcp:"$1" || echo "")',
  '  if [ "$pids" != "" ]; then',
  '    kill "$pids"',
  '    echo "Stopped $pids."',
  '  fi',
  '}',
  '',
  'function is_overriding_api_base_url() {',
  '  [ -n "$TEST_API_BASE_URL" ]',
  '}',
  '',
  'if ! is_overriding_api_base_url && ! steady_is_running ; then',
  '  # When this script exits, make sure the background mock server process is killed',
  '  trap \'kill_server_on_port "$MOCK_PORT"\' EXIT',
  '',
  '  # Start the mock server',
  '  bash ./scripts/mock --daemon',
  'fi',
  '',
  'if is_overriding_api_base_url ; then',
  `  echo -e "\${GREEN}✔ Running tests against \${TEST_API_BASE_URL}\${NC}"`,
  '  echo',
  'elif ! steady_is_running ; then',
  `  echo -e "\${RED}ERROR:\${NC} The test suite will not run without a mock Steady server"`,
  '  echo -e "running against your OpenAPI spec."',
  '  echo',
  '  echo -e "To run the server, pass in the path or url of your OpenAPI"',
  '  echo -e "spec to the steady command:"',
  '  echo',
  `  echo -e "  \\$ \${YELLOW}${steadyCommand} path/to/your.openapi.yml --host 127.0.0.1 -p $MOCK_PORT ${validatorFlags}\${NC}"`,
  '  echo',
  '',
  '  exit 1',
  'else',
  `  echo -e "\${GREEN}✔ Mock steady server is running with your OpenAPI spec\${NC}"`,
  '  echo',
  'fi',
  '',
  `if [ -n "\${STAINLESS_MOCK_PORT:-}" ] && ! is_overriding_api_base_url ; then`,
  '  export TEST_API_BASE_URL="http://127.0.0.1:$MOCK_PORT"',
  'fi',
  '',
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
