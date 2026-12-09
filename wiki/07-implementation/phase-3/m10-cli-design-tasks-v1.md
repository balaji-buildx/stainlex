---
title: M10 CLI target design, tasks (v1) — tasks 790–839
version: 1
status: draft 2026-12-09, awaiting the user's approval
milestone: M10
---

# M10 CLI target design, tasks

This page holds the outline task table for milestone M10 of **stainlex**, the open-source SDK generator with the
full functionality of Stainless and native `stainless.yml` migration. The design it serves is
[M10 CLI target design v1](m10-cli-design-v1.md). The task plan proper, with files, signatures, test titles and
commit messages per task, is written after the M8 gate (plan §2), because §5 of the design changes its details.

**Sizes:**
- **S:** about 0.3 agent hours;
- **M:** about 0.7 agent hours;
- **L:** about 1.5 agent hours.

**"Depends on"** lists the tasks that must land first; M8 tasks are 700–739. Every task ends with `pnpm check`
green for what it touches. Go builds run offline: `GOPROXY=off` with the seeded module cache.

---

## New diagnostics

The Stainless codes `CLI/UnsupportedMethodType`, `CLI/UnsupportedCookie` and `CLI/UnsupportedContentType` are
already catalogued (`stainless-diagnostics.constant.ts:17-19`). M10 adds two stainlex-owned codes to
`stainlex-diagnostics.constant.ts` and [F4](../../02-spec/f04-diagnostics.md). Their names are settled on the names
page (design decision 8), with a prefix that cannot be mistaken for Stainless's `CLI/`.

| Meaning | Severity | Raised when | Feature |
|---|---|---|---|
| Binary name unresolved | Error | Neither `binary_name` nor `targets.cli.production_repo` gives a name | F30 |
| Go surface unsupported | Error | The Go SDK is on the v1 surface (design decision 3) | F30 |

---

## Tasks 790–839

| Task | What | Size | Depends on |
|---|---|---|---|
| 790 | Wiki: dated notes on F30 and cli.md from 708, 709 and 711; the design's §5 rows marked settled | S | 737 |
| 791 | Config: honoured-key rows for `targets.cli.*` and `resources.*.methods.*.cli.*` (722 already accepts method-level `jsonl`); regenerate key ownership | S | 721, 722 |
| 792 | Writer-side resolution over 721's `ICliTargetModel`: the binary-name default from `productionRepo`, the Go SDK dependency defaults (design decision 9) | M | 721 |
| 793 | Method CLI exposure from 722's `IMethodCliModel`: `isEnabled` hides the method, `filter`, `format`; `$client` methods | S | 722 |
| 794 | `CliUnwritableShapeFinder`: the three `CLI/Unsupported*` Warnings, each omitting its method | M | 793 |
| 795 | Prerequisites in `inspect`: `go` present, Go module identity resolvable, v2 surface; the two new diagnostics | S | 727, 794 |
| 796 | CLI naming over `@stainlex/target-go/naming`: kebab command and flag names, Go call expressions | M | 726 |
| 797 | The command tree: resources, sub-resources, `$client` top level, collision Error, hidden methods | M | 793, 796 |
| 798 | `CliWriter` and `CliLanguageProfile` filled; artefacts `readme`, `license`, `organisationFiles`, no `apiMd` (727 already ships `runtime/`) | M | 727 |
| 799 | `runtime/` output: `json`, `jsonl`, `yaml`, `raw`, `pretty`; GJSON transforms; plain bytes when piped | L | 719 |
| 800 | `runtime/` input: stdin JSON and YAML, merge with flags, `@path`, `@file://`, `@data://`, `\@`, inside values; deterministic sniffing | L | 719 |
| 801 | `runtime/` pager: lazy pages into `$PAGER`, TTY only | M | 799 |
| 802 | `runtime/` explore TUI: navigation, `p`, `r`, `q`; model tests by scripted keys | L | 799 |
| 803 | Generated `cmd/<binary>/main.go` and the root command: global flags, `--version`, `--base-url`, `--debug`, environments | M | 797, 798 |
| 804 | Generated `pkg/cmd/<resource>.go`: one command per method calling the Go SDK; response handling | L | 797, 803 |
| 805 | Flag mapping: scalars, booleans, enums, required, path/query/header/body routing | L | 804 |
| 806 | Nested objects as dotted flags; arrays (spelling per 708) | M | 805 |
| 807 | Multipart uploads from `@path` | M | 800, 805 |
| 808 | Defaults and errors: `default_format`, `default_json_get_format`, `default_error_format`, `cli.format`, `cli.filter` and `--filter`; `--format-error`, `--transform-error` | M | 799, 804 |
| 809 | Pagination through the auto-pager; SSE output per 709 | M | 801, 804 |
| 810 | Raw binary downloads (flag per 709/711) | S | 804 |
| 811 | Package files: `go.mod` requiring the Go SDK and the library pins, `scripts/run` (with `@manpages`), the other scripts, CI workflow | M | 798, 712 |
| 812 | Offline build support: the throwaway `replace` (or `go.work`) beside the Go SDK for tests and the driver | M | 811, 719, 732 |
| 813 | Completion (bash, zsh, fish) and man pages from the binary, fixed date, fixed order | M | 803 |
| 814 | The CLI README from the profile's sections | M | 798, 813 |
| 815 | Edition `cli.2025-10-08`: the writer reads 721's `edition` (nothing toggles on it yet), one test | S | 792 |
| 816 | Generated tests `pkg/cmd/*_test.go` in the observed shape | M | 804 |
| 817 | Writer snapshot specs on the conformance fixtures | M | 808 |
| 818 | Process spec: the generated CLI compiles and runs offline on Go 1.22.12 and 1.27.3 | M | 812 |
| 819 | `GoreleaserRegistryPublisher`: `.goreleaser.yml`, the publish workflow, `release_environment`; registered for `cli` | M | 811, 709 |
| 820 | Homebrew cask block; `HOMEBREW_TAP_GITHUB_TOKEN` doctor check | S | 819 |
| 821 | macOS `notarize` block; the five `MACOS_*` doctor checks | S | 819 |
| 822 | release-please for the CLI repo: version file, tag, `--version` output | M | 819 |
| 823 | Release assets: the action's `release` mode uploads nothing goreleaser owns (`LocalGitHost`) | S | 822 |
| 824 | F39: `homebrew` and `macos` stop raising `Config/NotYetHonoured` | S | 820, 821 |
| 825 | `CliConformanceDriver`: Go driver program over the writer's `ICliCommandMap` (appendix §B.4), `prepareCommands` builds CLI and driver, `runCommand` | L | 728, 812 |
| 826 | Driver mapping: args to flags and stdin, env, `iterateAll` as `jsonl`, outcomes and errors | L | 825 |
| 827 | `notApplicable` entries for `cli`, one reason per scenario, by the design's mechanical rule | M | 826 |
| 828 | Conformance green on every expressible scenario | M | 827, 809 |
| 829 | `f30-acceptance-1`: `--format jsonl` across three pages | S | 809, 826 |
| 830 | `f30-acceptance-2`: stdin body | S | 800, 826 |
| 831 | `f30-acceptance-3`: `--file @./a.png` multipart | S | 807, 826 |
| 832 | `f30-acceptance-4`: `cli.enabled: false` hidden from the tree and `--help` | S | 797, 818 |
| 833 | `f30-acceptance-5`: completion and man pages identical across two runs | S | 813, 818 |
| 834 | Hosted-name guard on CLI output; no update check or telemetry in `runtime/` | S | 730, 811 |
| 835 | Flip `CliWriter` to `shipped`; `targets.cli` stops being a skipping Warning | S | 828–834 |
| 836 | Real configs: stainless-v0 builds its CLI; grid recorded as refused by the existing Go module-path rule | M | 835 |
| 837 | Wiki: F30 status, F30's acceptance 1 note (decision 7), key mapping notes, architecture note, names page rows | S | 836 |
| 838 | M10 close: `pnpm check`, `check:matrix` Go cells, `verify-wiki`, phase-gate check, proof section | S | 837 |
| 839 | Spare | — | — |

---

## Order

Four lanes after the M8 gate, merged in this order:
1. **Model and tree** (790–798): config, model, exposure, diagnostics, naming, tree, writer.
2. **Runtime** (799–802), in parallel with lane 1: it needs only the seeded libraries (719).
3. **Generated commands and plumbing** (803–818): needs lanes 1 and 2.
4. **Publishing** (819–824), in parallel with lane 3 once 811 lands; then **conformance and acceptance**
   (825–834), then **close** (835–838).

**Merge risk.** `packages/core/src/target-build.wiring.ts`, `packages/config/src/constants/honoured-keys.constant.ts`
and the generated `key-ownership.constant.ts` are also touched by M9. Tasks 791, 798, 819 and 835 rebase on M9's
latest and regenerate key ownership rather than hand-merge it.

---

## Estimate

| Size | Tasks | Agent hours |
|---|---|---|
| S | 19 | 5.7 |
| M | 23 | 16.1 |
| L | 7 | 10.5 |
| **Total** | **49 (plus 1 spare)** | **about 32** |

With review rounds (about 1.5×), about 48 agent hours.

---

## Self-review

| Acceptance line | Task |
|---|---|
| F30-1 `--format jsonl` across pages | 809, 829 |
| F30-2 stdin body | 800, 830 |
| F30-3 `@./a.png` multipart | 807, 831 |
| F30-4 `cli.enabled: false` hidden | 797, 832 |
| F30-5 completion and man pages identical across two runs | 813, 833 |
| Conformance green, N/A reasoned | 825–828 |
| No hosted name in output (P8) | 834 |
