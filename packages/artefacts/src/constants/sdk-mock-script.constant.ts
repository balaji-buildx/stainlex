import { sdkDevDependencies } from './sdk-dev-dependencies.constant.js';

/**
 * The text of a generated SDK's `scripts/mock`: starts a Prism mock server on `127.0.0.1:4010` for
 * the OpenAPI spec (F35).
 *
 * @remarks
 * The spec is the first argument, else `openapi_spec_url` from `.stats.yml`, which stainlex omits
 * for a local spec, so a local-spec SDK is given its spec path. `--daemon` runs Prism in the
 * background and waits for it to say it is listening, or to fail. Prism comes from the SDK's own
 * pinned devDependency through `npm exec`, never from a hosted registry of ours (P8).
 */
export const sdkMockScript = String.raw`#!/usr/bin/env bash

set -e

cd "$(dirname "$0")/.."

PRISM="@stoplight/prism-cli@${sdkDevDependencies['@stoplight/prism-cli']}"
HOST="127.0.0.1"
PORT="4010"

if [[ -n "$1" && "$1" != '--'* ]]; then
  SPEC="$1"
  shift
else
  SPEC="$(grep 'openapi_spec_url' .stats.yml | cut -d' ' -f2 || true)"
fi

if [ -z "$SPEC" ]; then
  echo "Error: no OpenAPI spec given, and .stats.yml has no openapi_spec_url."
  echo "Pass the path or URL of the spec: ./scripts/mock path/to/openapi.yml"
  exit 1
fi

echo "==> Starting mock server for $SPEC on $HOST:$PORT"

if [ "$1" == "--daemon" ]; then
  # Fetch Prism first, so the download does not count against the start-up timeout.
  npm exec --package="$PRISM" -- prism --version

  npm exec --package="$PRISM" -- prism mock "$SPEC" --host "$HOST" --port "$PORT" &> .prism.log &

  echo -n "Waiting for the mock server"
  attempts=0
  while ! grep -q "fatal\|Prism is listening" ".prism.log"; do
    attempts=$((attempts + 1))
    if [ "$attempts" -ge 300 ]; then
      echo
      echo "Timed out waiting for the mock server to start"
      cat .prism.log
      exit 1
    fi
    echo -n "."
    sleep 0.1
  done

  if grep -q "fatal" ".prism.log"; then
    echo
    cat .prism.log
    exit 1
  fi

  echo
else
  npm exec --package="$PRISM" -- prism mock "$SPEC" --host "$HOST" --port "$PORT"
fi
`;
