---
title: Stack decisions v6
version: 6
status: S17–S20 added 2026-12-11 (M13 spike 901) — the monitor's pins, on top of stack decisions v5
---

# Stack decisions v6

These are the technology choices for **stainlex**, the open-source SDK generator with the full functionality of
Stainless and native `stainless.yml` migration. Version 6 pins what the monitor (F48, milestone M13) loads: the Deno
runtime, the vendored script libraries, a cron library, and the Ajv finding on OpenAPI 3.0. Every pin was read from
registry or release metadata on 2026-12-11, under `minimumReleaseAge: 10080` (seven days) and
`trustPolicy: no-downgrade` in `pnpm-workspace.yaml`.

**Changes from [v5](stack-decisions-v5.md):**
- S1–S16 are unchanged and carried by reference from [v2](stack-decisions-v2.md) (S1–S4, S6–S8),
  [v3](stack-decisions-v3.md) (S9–S12), [v4](stack-decisions-v4.md) (S5, S13–S15) and v5 (S16). Nothing is copied
  here, so nothing can drift.
- S17–S20 are new.

| # | Layer | Choice |
|---|---|---|
| S1–S16 | As in v2–v5 | Unchanged |
| S17 | Script runtime | **Deno 2.9.8** (MIT, released 2026-10-21), by per-platform SHA-256. |
| S18 | Vendored script libraries | **`chai` 4.3.8, `moment` 2.29.4, `underscore` 1.13.6, `crypto-js` 4.2.0** (3.1.2 until 2026-12-15, see the crypto-js note), all MIT, as npm packages Deno loads, by integrity hash. |
| S19 | Cron (U-3) | **`croner` 11.0.1** (MIT, no dependencies, npm provenance): UTC five-field parsing and next-fire computation. |
| S20 | JSON Schema for OpenAPI 3.0 | **Ajv 8.20.0, as already pinned.** `nullable` needs no translation; `discriminator` needs the `discriminator: true` option. |

---

## Why S17: Deno 2.9.8

- **Which release.** The newest stable release at least seven days old on 2026-12-11. v2.9.9 was published
  2026-12-09, two days earlier, so it is out. v2.9.8 (2026-10-21, not a pre-release) is the newest older than the
  window. Source: the GitHub releases API for `denoland/deno`. Licence: MIT.
- **Hashes.** The SHA-256 of each release zip, from the release's asset digest. Each matches its `.sha256sum` asset
  (the Windows one is in PowerShell `Get-FileHash` layout, upper case; the value is the same).

| Platform | Asset (under `https://github.com/denoland/deno/releases/download/v2.9.8/`) | SHA-256 |
|---|---|---|
| Windows x64 | `deno-x86_64-pc-windows-msvc.zip` | `cba84b26e0df5ae7f74fc66b86a95b866872a86292ebd84fa1e959927edd93bf` |
| Linux x64 | `deno-x86_64-unknown-linux-gnu.zip` | `e890975bc2549807bbcc0b584ffafda72cc7c93349dd99c80483dd784f6c4609` |
| macOS arm64 | `deno-aarch64-apple-darwin.zip` | `9f0bf660393da2eaff044cdc7444cb08c73f235849b61d224d825a194ce7c98e` |
| macOS x64 | `deno-x86_64-apple-darwin.zip` | `4b2f5edd2639b7470f034238b321d7002d8dfb4726d8558f52c17afac370eb2c` |

- **When to move.** A later Deno joins only by a new row here, at least seven days after its release.

## Why S18: the vendored libraries

[Raw 10](../99-method/raw/10-monitor-research.md) §1.2 names the libraries Runscope scripts see. These four are
vendored at its versions, as `npm:` specifiers Deno resolves, so a script's `require`-style use works offline from
the seed (task 911). Integrity is the registry's `dist.integrity` (SHA-512, SRI).

| Package | Version | Licence | Integrity | Source |
|---|---|---|---|---|
| `chai` | 4.3.8 | MIT | `sha512-vX4YvVVtxlfSZ2VecZgFUTU5qPCYsobVI2O9FmwEXBhDigYGQA6jRXCycIs1yJnnWbZ6/+a2zNIF5DfVCcJBFQ==` | `https://registry.npmjs.org/chai/-/chai-4.3.8.tgz` |
| `moment` | 2.29.4 | MIT | `sha512-5LC9SOxjSc2HF6vO2CyuTDNivEdoz2IvyJJGj6X8DJ0eFyfszE0QiEd+iXmBvUP3WHxSjFH/vIsA0EN00cgr8w==` | `https://registry.npmjs.org/moment/-/moment-2.29.4.tgz` |
| `underscore` | 1.13.6 | MIT | `sha512-+A5Sja4HP1M08MaXya7p5LvjuM7K6q/2EaC0+iovj/wOcMsTzMvDFbasi/oSapiwOlt252IqsKqPjCl7huKS0A==` | `https://registry.npmjs.org/underscore/-/underscore-1.13.6.tgz` |
| `crypto-js` | 4.2.0 | MIT | `sha512-KALDyEYgpY+Rlob/iriUtjV6d5Eq+Y191A5g4UqLAi8CyGP9N1+FdVbkc1SxKc2r4YAYqG8JzO2KGL+AizD70Q==` | `https://registry.npmjs.org/crypto-js/-/crypto-js-4.2.0.tgz` |

- **crypto-js.** npm's `3.1.2` is the release of CryptoJS 3.1.2 (published 2013-05-07), so the name and version match
  raw 10 exactly. Releases before 4.2.0 have a published weak default in PBKDF2 (CVE-2023-46233, from memory and
  UNCONFIRMED against the advisory text). Matching Runscope's behaviour is the point of vendoring it, so the pin
  stays, and the script sandbox gives it no network and no secrets beyond the script's own variables.
  **Amended 2026-12-15 (release 0.1.2):** the pin is now `crypto-js` 4.2.0, because trivy gates the monitor image on
  3.1.2's critical CVEs (CVE-2023-46233, weak PBKDF2 defaults; CVE-2026-71851, insufficient entropy in random
  generation). Runscope compatibility is kept in the shim: `CryptoJS.PBKDF2` fills each option a script leaves out
  with 3.1.2's default (`keySize` 128/32, `iterations` 1, `hasher` SHA-1), so an imported script derives the same
  key, and passes an option the script sets through unchanged. Random generation is 4.2.0's secure one.
- **Not vendored, listed.** Chai JSON-Schema 1.1.0, chai-fuzzy, json2.js and marknote. This is the Fallback: none is
  pinned, and the importer reports each script that uses one as "needs attention".
- **Rules check.** `minimumReleaseAge` passes for all four (every version is years old). `trustPolicy: no-downgrade`
  compares a version with its own earlier releases; none of these four has an earlier release with provenance, so
  none can be a downgrade. Not run through pnpm: this task changes no `package.json` or lockfile, so task 911's
  first install is the proof.

## Why S19: croner 11.0.1

- **Choice.** `croner` is MIT, has no dependencies, and publishes with npm provenance. It parses five-field
  expressions and computes the next fire time in a given timezone, which stainlex fixes to UTC.
- **Version.** 11.1.0 was published 2026-12-05, six days before the spike, so it is inside the window. 11.0.1
  (2026-11-14, provenance attested, 27 days old) is the newest outside it.
- **Integrity.** `sha512-/fmHcoczPy5cMcmJ6ex7J7LAwb545V1dNmRrdDGP3hwStg/06IYP56YgBySCSdWGDz2PJYQyDukaR8b8R5o2HA==`
  (`https://registry.npmjs.org/croner/-/croner-11.0.1.tgz`).
- **Other candidate.** `cron-parser` 5.10.7 (MIT, provenance) is acceptable too, but depends on `luxon`, one more
  package under the supply-chain rules for no gain. Not chosen.
- **Not done in this spike.** croner's UTC five-field behaviour was not run: installing it here would change the
  lockfile. Task 910's first spec proves it (UNCONFIRMED until then). If it fails the rules, U-3 falls back to
  "in-house".

## Why S20: Ajv and OpenAPI 3.0

- **Fixture.** A schema with `nullable: true` on a string and a `oneOf` of two `const`-tagged objects under
  `discriminator: { propertyName }`, compiled with the repository's Ajv 8.20.0 (`node_modules`, unchanged).
- **Outcome.** Ajv understands `nullable` natively, so the design's `nullable` translation to a type array is not
  needed. `discriminator` is an unknown keyword under default strict mode; it compiles with `discriminator: true`,
  and then Ajv requires `type: object` beside it and a `const` or `enum` on the tag in each branch. It rejects a
  wrong tag and a wrong `nullable` value. The command and output are in the task 901 report.
