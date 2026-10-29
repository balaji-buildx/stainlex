import { mockServerBaseUrl, testBaseUrlVariable } from '@stainlex/sdk-model';

/**
 * The text of a generated SDK's `scripts/test`: runs Jest against a mock server (F35).
 *
 * @remarks
 * With `TEST_API_BASE_URL` set the tests go to that server and no mock is started. Otherwise a mock
 * already answering on the shared mock address (`127.0.0.1:4010`) is used, and if there is none `scripts/mock --daemon` starts
 * one, which is stopped again when the script exits by killing the PID `scripts/mock` recorded in
 * `.prism.pid`, so no `lsof` is needed and the stop works in Git Bash on Windows. Both scripts are run through `bash` rather than
 * executed, so they work whether or not the file writer can set an executable bit.
 *
 * The text is a template literal, so its only placeholders are the mock address and the name of the
 * variable that overrides it, both declared once in sdk-model; the script reads its own variables
 * without braces so it never contains another.
 */
export const sdkTestScript = String.raw`#!/usr/bin/env bash

set -e

cd "$(dirname "$0")/.."

function print_in_colour() {
  printf '\033[%sm%s\033[0m\n' "$1" "$2"
}

function mock_is_running() {
  curl --silent "${mockServerBaseUrl}" >/dev/null 2>&1
}

function stop_mock() {
  if [ -f .prism.pid ]; then
    kill "$(cat .prism.pid)" 2>/dev/null || true
    rm -f .prism.pid
    echo "Stopped the mock server."
  fi
}

function is_overriding_api_base_url() {
  [ -n "$${testBaseUrlVariable}" ]
}

if ! is_overriding_api_base_url && ! mock_is_running ; then
  # Whatever starts the mock stops it again when this script exits.
  trap stop_mock EXIT

  bash ./scripts/mock --daemon
fi

if is_overriding_api_base_url ; then
  print_in_colour '0;32' "Running tests against $${testBaseUrlVariable}"
  echo
elif ! mock_is_running ; then
  print_in_colour '0;31' "ERROR: The tests need a mock server running against your OpenAPI spec."
  echo
  echo "Start one with: ./scripts/mock path/to/openapi.yml"
  echo "or point ${testBaseUrlVariable} at a server that is already running."

  exit 1
else
  print_in_colour '0;32' "Mock server is running with your OpenAPI spec"
  echo
fi

echo "==> Running tests"
./node_modules/.bin/jest "$@"
`;
