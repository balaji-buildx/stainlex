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
# - tracing is off while the token is handled, and the token is never echoed or written to disk.
#
# How it authenticates (R-19, R-20, R8 runbook 1174-1178):
# - the first publish (0.1.0) creates the package, and needs the one-time `NPM_TOKEN` from the
#   `npm-first-publish` Environment. Without it the script stops at that step and names the runbook task;
# - after 1175 the token is gone and npm trusted publishing (OIDC) takes over: the package exists, no token is
#   set, and `npm publish --provenance` exchanges the job's id-token for a short-lived publish credential itself.
#
# The tarball is published exactly as packed: never unpacked, stripped or rewritten. npmjs records
# `_hasShrinkwrap` at publish, which is what makes installs from the registry honour npm-shrinkwrap.json.
#
# `--dry-run` runs every check and then `npm publish --dry-run`, which uploads nothing. A dry run never sets up
# the token, and a missing package only warns, so the R5 dry run (runbook 1173) passes before the first publish.

set -euo pipefail

# Tracing stays off for the whole script, since the token is tested in more than one place: a caller running
# `bash -x` must not get `[[ -n <token> ]]` in its log. The braces keep this `set` itself out of a trace.
{ set +x; } 2>/dev/null

# F39's pinned npm (`publishNpmVersion`); the npm job installs this same version. A spec keeps the three equal.
required_npm_version='11.6.2'

# The line the script stops with when the package does not exist yet and there is no token to create it with.
first_publish_message='first publish: see the R8 runbook, task 1174'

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

# Each answer is assigned before it is tested: a failed `$(...)` inside `[[ ]]` would not stop a `set -e` script.
registry_name="$(view_on_registry "${package_name}" name)"
package_exists=false
if [[ -n "${registry_name}" ]]; then
  package_exists=true
fi

# A version already on the registry is not published again.
registry_version="$(view_on_registry "${package_name}@${package_version}" version)"
if [[ "${registry_version}" == "${package_version}" ]]; then
  echo "${package_name}@${package_version} is already on the registry; nothing to publish."
  exit 0
fi

# Only the first publish needs the token: trusted publishing cannot be set up for a package that does not exist.
if [[ "${package_exists}" == false && -z "${NPM_TOKEN:-}" ]]; then
  if [[ "${dry_run}" == false ]]; then
    echo "${package_name} is not on the registry and NPM_TOKEN is not set: ${first_publish_message}." >&2
    exit 1
  fi
  echo "Dry run: ${package_name} is not on the registry and NPM_TOKEN is not set; the real run needs the" \
    "token (${first_publish_message})."
fi

publish_arguments=(publish "${tarball}" --provenance --access public)
if [[ "${dry_run}" == true ]]; then
  publish_arguments+=(--dry-run)
elif [[ -n "${NPM_TOKEN:-}" ]]; then
  # A user config in the scratch folder, outside the workspace and deleted when the script exits. It holds the
  # literal reference `${NPM_TOKEN}`, which npm expands from the environment when it reads the file, so the token
  # itself is never written anywhere. It replaces any user config, so nothing else can supply a credential.
  user_config="${scratch}/npmrc"
  printf '%s\n' '//registry.npmjs.org/:_authToken=${NPM_TOKEN}' > "${user_config}"
  export NPM_CONFIG_USERCONFIG="${user_config}"
fi

npm "${publish_arguments[@]}"
