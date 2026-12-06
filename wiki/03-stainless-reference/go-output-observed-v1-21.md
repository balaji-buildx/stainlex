---
title: Go output observed in public Stainless SDKs (v1, part 21)
sources:
  - https://github.com/kernel/hypeman-go/tree/8dd4897f39b16acbdbbfe1d72bfcd15a467719c8
  - https://github.com/OneBusAway/go-sdk/tree/f279718bf2808d8b49ca2d25869fc4aa97094c5a
  - https://github.com/knocklabs/knock-go/tree/4b86a0d68f0ac65c1b1ccca2cca5b4893ee572ac
retrieved: 2026-12-06
---

# Go output observed (v1, part 21): the Go SDK's `ci.yml`

This page continues [Go output observed (v1)](go-output-observed-v1.md) and parts [2](go-output-observed-v1-2.md) to
[20](go-output-observed-v1-20.md). The keys H (hypeman-go), O (OneBusAway go-sdk) and K (knock-go), the citation form and
the provenance rule of part 1 apply. Everything is paraphrased, and nothing was executed. The three files are read in
stainlex's pinned reference cache: `test/reference/.cache/{hypeman-go-0.21.0,onebusaway-go-1.16.0,knock-go-1.5.0}-source/.github/workflows/ci.yml`,
pinned in each fixture's `reference.json` (include rule `^[.]github/workflows/ci[.]yml$`) by `pnpm reference:fetch`
(M5b task 466, fix round 1). It corrects the recon summary of part 1 ("CI"), whose cited line ranges were not the
files'.

**Provenance, 2026-12-06.** The first draft of this page read the three files directly through the GitHub API, outside
the pinned-fetch route. That read is replaced by the pinned fetch of the same date: the three fixtures were re-pinned
with the new include rule, no existing file's SHA-256 moved, and the cached bytes are identical to the bytes first read,
so no citation and no output changed.

## 1. What the three files hold

H and O are the same 82-line file but for the hosted repository's name and the quote style of the branch filters
(H single quotes, O double). K is an older 43-line form.

| Shape | H and O | K |
|---|---|---|
| Triggers | `push` on every branch but a list of excluded generator branches (`integrated/**`, `stl-preview-head/**`, `stl-preview-base/**`, `generated`, `codegen/**`, with `codegen/stl/**` re-included), and `pull_request` with `branches-ignore` of the two preview branches (O `:2-15@f279718`) | `push` with `branches-ignore` of `generated`, `codegen/**`, `integrated/**` and the two preview branches; no `pull_request` (K `:2-9@4b86a0d`) |
| `build` job | uploads a tarball to the hosted package service with an OIDC token, only in the hosted generator's own repository (O `:18-48`) | none |
| `lint` job | `timeout-minutes: 10`, `name: lint`, a runner that is a hosted runner in the hosted generator's repositories and `ubuntu-latest` elsewhere, and `if: github.event_name == 'push' \|\| github.event.pull_request.head.repo.fork`; then checkout, a step named `Setup go` on `actions/setup-go` with `go-version-file: ./go.mod`, and `Run lints` running `./scripts/lint` (O `:49-64`) | the same job with no `if:` (K `:12-26`) |
| `test` job | the same head, then checkout, `Setup go`, `Bootstrap` running `./scripts/bootstrap` and `Run tests` running `./scripts/test` (O `:65-82`) | the same with no `if:` (K `:27-43`) |
| Action references | pinned by commit: `actions/checkout@de0fac2e4500dabe0009e67214ff5f5447ce83dd # v6.0.2`, `actions/setup-go@40f1582b2485089dde7abd97c1529aa768e1baff # v5.6.0` (O `:56,59`) | tags: `actions/checkout@v4`, `actions/setup-go@v5` (K `:18,21`) |

All three agree on the two jobs' names, `timeout-minutes: 10`, the `Setup go` step on Go read from `go.mod`, the step
names and the scripts each step runs. None has a version matrix.

## 2. What the Go target writes from it

- **Written as H and O have it:** the `lint` and `test` jobs with `timeout-minutes: 10`, the fork `if:`, the
  commit-pinned actions with their tag comments, the step names, and `ubuntu-latest`.
- **Not written (P8):** the `build` job, its OIDC token and upload, and the hosted runner choice.
- **Stainlex's own (UNCONFIRMED):** the branch filters. The excluded branches are the hosted generator's own working
  branches; H and O exclude them and K excludes a subset. The Go target writes `push` on every branch and a bare
  `pull_request`, as the Python target's `ci.yml` does (F22), so a customer branch named like one of them is still
  tested. The alternatives are O's exact lists or K's `branches-ignore`.
