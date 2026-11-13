/** Where the PyPI publish workflow is written (release workflow observed, §5.2). */
export const pypiPublishWorkflowPath = '.github/workflows/publish-pypi.yml';

/** Where the PyPI publish script is written (release workflow observed, §5.3). */
export const pypiPublishScriptPath = 'bin/publish-pypi';

/** The secret a token-mode PyPI publish reads, and the release doctor checks (§5.2, §5.5). */
export const pypiTokenVariable = 'PYPI_TOKEN';

/**
 * The uv version the workflow installs: `0.9.13`, the value observed in
 * `an-py publish-pypi.yml:17-19@40155da` (release workflow observed, §5.2). Whether Stainless pins it
 * is UNCONFIRMED.
 */
export const pypiPublishUvVersion = '0.9.13';

/**
 * The index the script asks about files already uploaded, so a re-run skips them. UNCONFIRMED:
 * stainlex's own, because §8 observes no idempotent check. It is PyPI's simple index.
 */
const pypiCheckUrl = 'https://pypi.org/simple/';

/**
 * The text of `bin/publish-pypi`: build into a clean `dist`, then publish with `uv publish`.
 *
 * @remarks
 * Shaped from `an-py bin/publish-pypi:3-7@40155da` (release workflow observed, §5.3; bot-only): `rm -rf
 * dist`, `mkdir -p dist`, `uv build`, `uv publish`. Stainlex's own, UNCONFIRMED choices:
 * - the token is optional, as `bin/publish-npm` treats `NPM_TOKEN`: with none, the job must hold the
 *   id-token permission, and `uv publish` then uses PyPI trusted publishing, which it selects by
 *   itself on GitHub Actions. PyPI by OIDC is not observed (§8);
 * - the token reaches uv as `UV_PUBLISH_TOKEN`, where `an-py :7` passes `--token=$PYPI_TOKEN`: it is
 *   never printed (tracing is off while it is handled) and never on a command line;
 * - `--check-url` makes uv skip a file the index already holds, so a re-run succeeds (F39 "idempotent
 *   publishing");
 * - `pipefail` beside `-eux`, where `an-py :3` sets `-eux` alone;
 * - uv builds under every edition, also where the SDK is not on uv (`is-py` runs Rye): the package's
 *   `pyproject.toml` names its build backend, which uv honours.
 */
export const pypiPublishScript = `#!/usr/bin/env bash

set -euxo pipefail

# A token publishes when ${pypiTokenVariable} is set. Without one, PyPI trusted publishing (OIDC)
# needs a GitHub Actions job with the id-token: write permission. Tracing is off here, so the token
# is never printed, and uv reads it from its environment, never from the command line.
set +x
if [[ -n "\${${pypiTokenVariable}:-}" ]]; then
  export UV_PUBLISH_TOKEN="\${${pypiTokenVariable}}"
elif [[ -z "\${ACTIONS_ID_TOKEN_REQUEST_TOKEN:-}" ]]; then
  echo "ERROR: ${pypiTokenVariable} is unset or empty. With api-token publishing, set the ${pypiTokenVariable} secret; with oidc, run in a GitHub Actions job with the id-token: write permission"
  exit 1
fi
set -x

rm -rf dist
mkdir -p dist
uv build
# Files the index already holds are skipped, so running this twice succeeds.
uv publish --check-url ${pypiCheckUrl}
`;
