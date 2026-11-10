---
title: Phase 2 reference SDKs
sources:
  - https://github.com/anthropics/anthropic-sdk-python
  - https://github.com/anthropics/anthropic-sdk-go
  - https://github.com/isaacus-dev/isaacus-python
  - https://github.com/isaacus-dev/openapi
  - https://github.com/OneBusAway/python-sdk
  - https://github.com/OneBusAway/go-sdk
  - https://github.com/OneBusAway/sdk-config
  - https://github.com/kernel/hypeman-go
  - https://github.com/kernel/hypeman
  - https://github.com/knocklabs/knock-go
  - https://github.com/knocklabs/docs
  - https://github.com/openai/openai-python
retrieved: 2026-11-10
---

# Phase 2 reference SDKs

Stainlex is an open-source SDK generator that rebuilds the full functionality of Stainless. Phase 2 adds Python and
Go output, and it needs real Stainless-generated SDKs to compare against. This page records which public SDKs were
chosen as reference fixtures, which were rejected and why, what the `.stats.yml` file proves, and what is still
unconfirmed.

**Sources.** Everything comes from recon R1 (read-only, decision D97), run on 2026-11-10 with the GitHub API,
HTTP HEAD requests and the Wayback CDX index. The repositories above were read at the pinned commits below. All were
retrieved 2026-11-10. Nothing cloned during the recon was executed. The choice is
[D103](../06-decisions/decision-log-phase-2.md) item 1 (design §3.2 of the M4 design). Anything not directly
observed is marked **UNCONFIRMED**.

**Pins.** The `reference.json` files that record these pins land with task 303, at
`test/reference/<fixture>/reference.json`. They do not exist yet, so the path is plain text here, not a link. Until
then this page is the only record, and it is taken from R1's SHAs.

## 1. The fixture table

Eight fixtures: three Python, four Go, and one surface-only reference. Go **v1** and **v2** name the generated
surface, not the module path. v1 is `field.go` with `param.Field[T]` and the `F`, `Null` and `Raw` helpers, and no
`packages/param`. v2 is `packages/param` and `packages/respjson` with `param.Opt[T]`. The `/vN` module suffix does
not predict the surface: anthropic-sdk-go at the pin is module v1.x yet already v2-surface.

| Fixture | Language and surface | Pin | Role | Spec | Config pairing evidence |
|---|---|---|---|---|---|
| anthropic-sdk-python | Python, uv | v0.90.0 `40155dac9afd9a8ae5d2bb70e1269a2c2671026e` | Parity | Archived on Wayback, SHA-256 verified | No public config; derived. Same `config_hash` as anthropic-sdk-typescript 0.85.0 |
| isaacus-python | Python, Rye | `12b6674c5e050a83614c4f50fd0a6f848747aa94` (2026-02-05, between tags) | Adoption | `isaacus-dev/openapi@7055efce`: MD5 `8343f878...` equals `openapi_spec_hash`; SHA-256 `a9cacf65...` equals the URL hash | MD5 of `config/stainless.yaml@4d7631bd25f78e3cec9c9fcb73731ed8f4129206` (`9040e735...`) equals `config_hash`; byte-identical to the already pinned config. The only fully verified triple |
| OneBusAway python-sdk | Python, Rye | v1.31.0 `b90fe1f15304f94c8af9ef80c489d118039b48c4` (2026-08-23) | Adoption | `OneBusAway/sdk-config` `stainless/openapi.yml` | Date only: `sdk-config@c42d3d0a` (2026-08-23 07:01 UTC) precedes the SDK commit at 07:12. The SDK `.stats.yml` has no hashes. UNCONFIRMED |
| anthropic-sdk-go | Go v2 | v1.31.0 `80df704eaf3b37a240e52bd22a46096637c6e2d7` | Parity | The same archived spec | Derived; same `config_hash` as the Python pin |
| hypeman-go | Go v2 | v0.21.0 `8dd4897f39b16acbdbbfe1d72bfcd15a467719c8` (2026-07-28) | Adoption, with real hand-written `lib/` | `kernel/hypeman@ebac6953`: `openapi.yaml` MD5 equals `openapi_spec_hash` | MD5 `6c3d12df...` of `stainless.yaml@ebac695358a148ecf83102e35a4311b9a358f33e` equals `config_hash`. Exact. The already pinned `kernel/hypeman` revision `8e3604ed` is later and matches no SDK, so `ebac6953` is a new fixture revision |
| OneBusAway go-sdk | Go v1 | v1.16.0 `f279718bf2808d8b49ca2d25869fc4aa97094c5a` (2026-08-23) | Adoption | As the Python row | Date only (go-sdk commit 07:11 follows the config at 07:01). UNCONFIRMED |
| knock-go | Go v1 | v1.5.0 `4b86a0d68f0ac65c1b1ccca2cca5b4893ee572ac` (2025-06-06) | Surface reference | Spec UNCONFIRMED | `knocklabs/docs@7f0146cf` (2025-05-15) MD5 `2ae8965d...` equals `config_hash` for knock-go v1.1.0 to v1.5.0 |
| openai-python | Python | v2.54.0 `03b3ec474241fe3a73c4818dc6b886da28faaf91` (2026-08-11) | Surface only, no parity claim | Not reproducible | None |

### Facts that shaped the choices

- **One spec serves three languages.** The Anthropic spec hash `04225437...c83cc9` appears in the `.stats.yml` of
  both anthropic-sdk-python (commit `c78eef7e`, first tagged in v0.90.0) and anthropic-sdk-go (commit `7c42ca9b`,
  first tagged in v1.31.0). Both also carry the same `configured_endpoints` (34), `openapi_spec_hash`
  (`cae9199a...`) and `config_hash` (`fcc34074...`) as anthropic-sdk-typescript. So one spec plus one derived config
  gives parity in TypeScript, Python and Go.
- **The next releases are not usable.** Python v0.91.0 and Go v1.32.0 keep the spec hash but add hand-written Bedrock
  code. The releases before (0.89.0 and 1.30.0) and after (0.92.0 and 1.33.0) carry other specs.
- **The Wayback copy is gzip-compressed.** The capture `20261016214042` is a 70,813-byte gzip body that decodes to
  730,666 bytes, and its SHA-256 equals the hash above. The live bucket returns 404. The fetcher must therefore
  decode content-encoding.
- **The openai-python row exists because of D103 item 1.** It is the last Stainless-era release (the repository moved
  to Castiron on 2026-08-12). It is read for webhooks, WebSockets and multiple environments, and every file read
  must pass the design's provenance rule.

## 2. Rejected or deferred

| Candidate | Reason |
|---|---|
| lithic-python, lithic-go | Spec not recoverable (0 of 12 sampled spec URLs on Wayback, bucket 404) and no config. They stay read-only surface references (lithic-go has the clearest Go v1 surface) |
| openai-go, and openai-python beyond v2.54.0 | Generated by Castiron since 2026-08-12. The Stainless-era spec (`31fcc3c9...`) was not found in public `openai-openapi` history (9 commits checked), the bucket returns 404 and Wayback has no capture |
| kernel-python-sdk, kernel-go-sdk | No public spec or config for the main API |
| hypeman-python | Three `.stats.yml` commits and no hashes |
| lightspark grid | Only Kotlin and JS SDKs exist |
| scale-agentex-python | The config (changed 2026-09-25) is newer than the SDK's last `.stats.yml` (2026-09-21); hand-edited tree; Python 3.11 or later |
| sdk-python-apollo | One endpoint, hand edits after generation, and the config MD5 differs from `config_hash`. Useful only as a negative adoption test |
| stainless-v0, pet-store and other pinned configs | No Python or Go SDK repositories found. Not exhaustively searched for the configs not listed |

R1 also listed knock-python v1.5.0 and openmrp-go v0.36.0 as optional extras. They are not in the fixture set:
knock-python duplicates knock-go, and openmrp's spec is not public.

## 3. What `.stats.yml` proves

- **`config_hash` is the MD5 of the raw Stainless config bytes.** Checked against the isaacus config (equals
  `config_hash` at `12b6674c`), 28 revisions of the kernel/hypeman config, and a knocklabs/docs revision.
- **`openapi_spec_hash` is the MD5 of the source spec file.** Checked for isaacus and kernel/hypeman.
- **The hash inside `openapi_spec_url` is the SHA-256 of the transformed spec.** It equals the raw in-repo SHA-256
  for isaacus and Anthropic. It does not for kernel/hypeman (raw `869867b6...` against URL `eb4f6a68...`), so
  hypeman's spec identity rests on the MD5 alone.
- **The stlc migration thins the file.** After a repo moves to the newer stlc workspace layout (OneBusAway
  2026-08-11, isaacus 2026-08-23, agentex 2026-09-21, lithic and kernel in 2026-10), `.stats.yml` is the single line
  `configured_endpoints: N`. There is no spec URL and no `config_hash`, so pairing is by date and commit proximity
  only. Commits before the migration keep the hash keys.
- **Public stlc workspace layouts exist.** scaleapi/scale-agentex keeps `stainless/` with the config, a
  `workspace.json` (keys `openapi_spec`, `stainless_config`, `output_path`) and `custom-code/<lang>/`.
  OneBusAway/sdk-config keeps the spec, config and per-language `custom-code` JSON snapshots in one repo. Lithic has
  a public commit recording an unresolved custom-code conflict (2026-10-20), so conflict states occur in real repos.
  This matters for `adopt`.

## 4. UNCONFIRMED

- Lithic latest-release SHAs, and the custom code and config of kernel-python and kernel-go.
- Byte equivalence of the OneBusAway (Python and Go) spec and config with the SDK commit: the stlc-era stats carry
  no hashes. The same holds for open-mrp, and for the knock spec, whose hash was not reproduced in the docs repo.
- Wayback coverage of any non-Anthropic spec (sampled: hypeman 0 of 8, lithic 0 of 12, isaacus, knock and openai
  0 of 1 each).
- Whether an OpenAI spec exists publicly (9 commits checked).
- Whether hypeman-go's `lib/` is tracked by stlc as custom code or is plain hand-written code (only file names were
  inspected).

## 5. Appended 2026-11-10: second-tag pins (M6 task 531)

Four more fixtures, each a second tag of a reference SDK whose method list differs from the main pin by removed
methods, are pinned for the surface-diff tests: `anthropic-sdk-typescript-0.32.1`, `anthropic-sdk-python-0.40.0`,
`anthropic-sdk-go-0.2.0-alpha.5` and `openai-python-1.65.0`, each under `test/reference/`. They hold `api.md`,
`.stats.yml` where present and `scripts/` only. The breaks and their evidence are in
[breaking-change workflows observed](breaking-change-observed-v1.md), section 6.

---

## Dated append, 2026-11-10 (M7 task 600)

This page is superseded by [reference SDKs v2](reference-sdks-v2.md), which adds three TypeScript pins, the
public-branch check and the real hypeman revisions. Shortfall recorded under controller ruling ON-12: after the task
600 search, tier A (both hashes verified) stands at TypeScript 3, Python 1 (isaacus-python) and Go 1 (hypeman-go).
The Anthropic fixtures are tier B and not counted. The candidates rejected, and why, are in v2 §3.
