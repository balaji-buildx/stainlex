# @stainlex/cli

Stainlex is an open-source SDK generator with the full functionality of Stainless. It reads an unchanged
`stainless.yml` natively, and it adopts existing Stainless-generated SDK repositories with their custom code
intact.

Source, docs and issues: <https://github.com/balaji-buildx/stainlex>.

## Install

Stainlex needs Node 24.18 or later.

```sh
npm i -g @stainlex/cli
stainlex --help
```

Or run it without installing:

```sh
npx @stainlex/cli --help
```

The package ships an `npm-shrinkwrap.json`, so npm installs the exact dependency versions it was tested with.
pnpm and yarn ignore a shrinkwrap file and resolve the dependency ranges in `package.json` instead.

## Commands

| Command | What it does |
|---|---|
| `stainlex init` | Writes a first config for your spec. |
| `stainlex lint` | Checks your spec and config and reports diagnostics. |
| `stainlex build` | Builds every enabled target and runs its checks. |
| `stainlex migrate` | Migrates a Stainless config to a stainlex one. |
| `stainlex adopt` | Adopts an existing Stainless-generated SDK repository, keeping its custom code. |

Run `stainlex <command> --help` for each command's flags. The full documentation is at
<https://github.com/balaji-buildx/stainlex>.

## Monitor quick start

`stainlex monitor` runs API checks against your SDK and its API. It replaces a Runscope setup.

```sh
stainlex monitor import runscope   # convert a Runscope export into check files
stainlex monitor generate          # generate checks from your spec
stainlex monitor run               # run the checks once
stainlex monitor init --target github   # write the workflow that runs them on a schedule
```

A `stainlex monitor setup` command, which does the above in one guided step, arrives in a later release.

To run the checks as a service, use the image `ghcr.io/balaji-buildx/stainlex-monitor` (linux/amd64 only).

## Verify a release

Every release is built by the `release.yml` workflow in GitHub Actions. Check what you download before you run it.

**The npm package.** In a project that has installed `@stainlex/cli`, check the registry signatures and the
provenance attestation:

```sh
npm audit signatures
```

**The monitor image.** It is signed keyless with cosign. Verify the signature of the release you pulled:

```sh
cosign verify ghcr.io/balaji-buildx/stainlex-monitor:<version>   --certificate-identity-regexp '<CERTIFICATE-IDENTITY-REGEXP>'   --certificate-oidc-issuer https://token.actions.githubusercontent.com
```

<!-- controller: raw 13 does not give the certificate identity; fill <CERTIFICATE-IDENTITY-REGEXP> from release.yml (task 1141). -->

**The release files.** Download `SHA256SUMS` and the files it lists from the GitHub Release, then check them:

```sh
sha256sum -c SHA256SUMS
```

To report a vulnerability, see the [security policy](https://github.com/balaji-buildx/stainlex/blob/main/SECURITY.md).

## Licence

Stainlex is licensed under the GNU Affero General Public License, version 3 or (at your option) any later
version: <https://github.com/balaji-buildx/stainlex/blob/main/LICENSE>.

**Generated output is not covered by the AGPL.** Every file stainlex writes into an SDK, artefact or
repository it builds is yours to use under the licence your configuration names, or Apache-2.0 if it names
none. See <https://github.com/balaji-buildx/stainlex/blob/main/LICENSE-EXCEPTION>.

## Privacy

Stainlex sends no telemetry. It makes no network call you did not ask for.
