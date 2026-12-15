#!/usr/bin/env bash
#
# Publishes the audited @stainlex/cli tarball to npm with provenance (release 0.1, R5). The `npm` job of
# `.github/workflows/release.yml` runs it on the tarball the `build` job packed, after checking SHA256SUMS:
#
#   bash tools/release/publish-cli-npm.sh <tarball> [--dry-run]
#
# The rules are F39's (`packages/release/src/constants/npm-publish.constant.ts`):
# - npm publishes with npm@11.6.2 (`publishNpmVersion`), which the npm job installs; trusted publishing needs a
#   recent npm, so any other version is refused rather than used;
# - a version already on the registry is not published again, so a re-run of the job succeeds;
#
# It authenticates with npm trusted publishing (OIDC) only (R-19, R-20): no token is read or written, and
# `npm publish --provenance` exchanges the job's id-token for a short-lived publish credential itself.
#
# The tarball is published exactly as packed: never unpacked, stripped or rewritten. npmjs records
# `_hasShrinkwrap` at publish, which is what makes installs from the registry honour npm-shrinkwrap.json.
#
# `--dry-run` runs every check and then `npm publish --dry-run`, which uploads nothing.

set -euo pipefail

# F39's pinned npm (`publishNpmVersion`); the npm job installs this same version. A spec keeps the three equal.
required_npm_version='11.6.2'

usage='usage: publish-cli-npm.sh <tarball> [--dry-run]'

tarball="${1:-}"
dry_run=false
if [[ -z "${tarball}" || $# -gt 2 ]]; then
  echo "${usage}" >&2
  exit 2
fi
if [[ $# -eq 2 ]]; then
  if [[ "$2" != '--dry-run' ]]; then
    echo "${usage}" >&2
    exit 2
  fi
  dry_run=true
fi
if [[ ! -f "${tarball}" ]]; then
  echo "No tarball at ${tarball}." >&2
  exit 1
fi

npm_version="$(npm --version)"
if [[ "${npm_version}" != "${required_npm_version}" ]]; then
  echo "npm ${npm_version} is on PATH; publishing needs npm ${required_npm_version}." >&2
  exit 1
fi

# The name and version come from the tarball's own package.json, so what is checked is what is published.
# tar runs beside the tarball on its bare file name: GNU tar reads a `C:` in a Windows path as a remote host.
manifest="$(cd "$(dirname "${tarball}")" && tar -xzOf "$(basename "${tarball}")" package/package.json)"
read -r package_name package_version < <(
  node -e 'const m = JSON.parse(process.argv[1]); if (m.name && m.version) console.log(`${m.name} ${m.version}`);'     "${manifest}"
)
# A failure inside `< <(...)` does not itself stop a `set -e` script (only `read` meeting no input does), so an
# unread name or version is checked here.
if [[ -z "${package_name:-}" || -z "${package_version:-}" ]]; then
  echo "Could not read the name and version from ${tarball}'s package.json." >&2
  exit 1
fi

# Scratch files live outside the workspace (the runner's temp folder) and go when the script exits.
scratch="$(mktemp -d "${RUNNER_TEMP:-${TMPDIR:-/tmp}}/publish-cli-npm.XXXXXX")"
trap 'rm -rf "${scratch}"' EXIT

# Asks the registry with `npm view` and prints its answer. A 404 (no such package, or no such version of it)
# prints nothing; any other failure (the network, the registry) stops the script rather than reading as absent.
# Its errors go to a file, so a warning on stderr can never be mistaken for an answer.
view_on_registry() {
  local answer
  if answer="$(npm view "$@" 2> "${scratch}/view-errors")"; then
    printf '%s' "${answer}"
  elif ! grep -q 'code E404' "${scratch}/view-errors"; then
    echo "npm view $* failed:" >&2
    cat "${scratch}/view-errors" >&2
    exit 1
  fi
}

# A version already on the registry is not published again.
registry_version="$(view_on_registry "${package_name}@${package_version}" version)"
if [[ "${registry_version}" == "${package_version}" ]]; then
  echo "${package_name}@${package_version} is already on the registry; nothing to publish."
  exit 0
fi

publish_arguments=(publish "${tarball}" --provenance --access public)
if [[ "${dry_run}" == true ]]; then
  publish_arguments+=(--dry-run)
fi

npm "${publish_arguments[@]}"
