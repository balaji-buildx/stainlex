import { mockServerHost, mockServerPort } from '@stainlex/sdk-model';

/**
 * The text of a generated SDK's `scripts/mock`: starts a Prism mock server on the shared mock address
 * (`127.0.0.1:4010`, declared once in sdk-model) for the OpenAPI spec (F35).
 *
 * @remarks
 * The spec is the first argument, else the `scripts/mock-spec.json` that ships in the repository, so
 * the mock never fetches a spec from anywhere (P8). `--daemon` runs Prism in the background, records
 * its PID in `.prism.pid` and waits until it says it is listening, or has died.
 *
 * Prism is run with `node` straight from the SDK's own pinned devDependency, not through `npm exec`.
 * That keeps the recorded PID the PID of Prism itself, so `scripts/test` can stop exactly that
 * process on every platform, Git Bash on Windows included, where there is no `lsof` and killing an
 * `npm` wrapper would leave Prism holding the port. `--multiprocess=false` keeps it that one process:
 * Prism forks a worker that holds the port when `NODE_ENV` is `production`, which killing the
 * recorded PID would not stop.
 *
 * The text is a template literal, so the only placeholders in it are the two address constants; the
 * script reads its own variables without braces so it never contains another.
 */
export const sdkMockScript = String.raw`#!/usr/bin/env bash

set -e

cd "$(dirname "$0")/.."

HOST="${mockServerHost}"
PORT="${mockServerPort}"
PID_FILE=".prism.pid"
LOG_FILE=".prism.log"

if [[ -n "$1" && "$1" != '--'* ]]; then
  SPEC="$1"
  shift
else
  SPEC="scripts/mock-spec.json"
fi

if [ ! -f "$SPEC" ]; then
  echo "Error: the OpenAPI spec $SPEC does not exist."
  echo "Pass the path of the spec: ./scripts/mock path/to/openapi.yml"
  exit 1
fi

PRISM_BIN="$(node -p "require.resolve('@stoplight/prism-cli/dist/index.js')" 2>/dev/null)" || {
  echo "Error: @stoplight/prism-cli is not installed. Run npm install first."
  exit 1
}

echo "==> Starting mock server for $SPEC on $HOST:$PORT"

if [ "$1" == "--daemon" ]; then
  node "$PRISM_BIN" mock "$SPEC" --host "$HOST" --port "$PORT" --multiprocess=false &> "$LOG_FILE" &
  echo $! > "$PID_FILE"

  echo -n "Waiting for the mock server"
  attempts=0
  while ! grep -q "Prism is listening" "$LOG_FILE"; do
    attempts=$((attempts + 1))
    if ! kill -0 "$(cat "$PID_FILE")" 2>/dev/null || [ "$attempts" -ge 300 ]; then
      echo
      echo "The mock server did not start:"
      cat "$LOG_FILE"
      kill "$(cat "$PID_FILE")" 2>/dev/null || true
      rm -f "$PID_FILE"
      exit 1
    fi
    echo -n "."
    sleep 0.1
  done

  echo
else
  exec node "$PRISM_BIN" mock "$SPEC" --host "$HOST" --port "$PORT" --multiprocess=false
fi
`;
