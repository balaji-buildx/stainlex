---
title: Stack decisions v3
version: 3
status: S9–S12 settled 2026-11-10 (D98, D103) — adds the Python and Go toolchain to stack decisions v2
---

# Stack decisions v3

These are the technology choices for **stainlex**, the open-source SDK generator with the full functionality of
Stainless and native `stainless.yml` migration. Version 3 adds the Python and Go toolchain that phase 2
([M4 design](phase-2/m4-design-v1.md) §3.5) needs.

**Changes from [v2](stack-decisions-v2.md):**
- S1–S8 are unchanged and are carried by reference. Read them in v2; they are not copied here, so they cannot drift.
- S9–S12 are new: uv, the Python formatter and type checkers, mypy, and Go.
- Every new version below is an exact pin. A bump is a deliberate, diffable event, as it is for S8.

| # | Layer | Choice |
|---|---|---|
| S1–S8 | As in [v2](stack-decisions-v2.md) | Unchanged |
| S9 | Python toolchain manager | **uv**, with uv-managed Pythons at the lowest declared version and 3.14 |
| S10 | Python formatter and type checker | **`@astral-sh/ruff-wasm-nodejs` 0.17.3** (exact), and **pyright 1.1.399** from npm |
| S11 | Python second type checker | **mypy 1.17**, required (amended 2026-11-14, see below), from the seeded wheelhouse |
| S12 | Go toolchain | **Go**: the fixture's `go` directive version, plus **1.27.3**, with `gofmt` and `go vet` |

---

## Why each one

- **S9, uv.** Stainless's newer Python SDKs use uv (anthropic-sdk-python); Rye is no longer developed and gets no
  security updates, so it is not adopted
  (M4 recon R2 §4, retrieved 2026-11-10).
  - uv installs and caches its own Pythons (`UV_PYTHON_INSTALL_DIR`), so a run needs no system Python.
  - The two versions are the lowest `requires-python` a fixture declares (3.9 for the pinned fixtures, R6) and
    3.14, which matches the lowest-and-highest rule in the generated `scripts/test`.
  - Offline runs use `--offline`, `--no-index` and `-f <wheelhouse>`. The wheelhouse is built once by
    `pip download` in the seed tool ([M4 design](phase-2/m4-design-v1.md) §3.5 item 6).
- **S10, ruff.** Stainless's Python SDKs format with ruff only (lithic-python, anthropic-sdk-python
  `scripts/format`; R2 §1). It is bundled as pinned WASM, so the generator needs no native ruff and the formatter
  is a versioned input to output bytes (D103 item 3).
  - **Version is 0.17.3, not 0.17.4.** 0.17.4 was published 2026-11-05, but the workspace pnpm
    `minimumReleaseAge` (7 days) blocks it until 2026-11-12. The age was not lowered. **A bump to 0.17.4 is
    planned** after that date; the pinned output hash must be re-checked when it happens (task 312 spike).
  - **WASM formats but does not apply fixes.** `Workspace.check` returns diagnostics with `fix.edits[]`, but
    nothing applies them. Stainless runs `ruff format`, `ruff check --fix`, then `ruff format` again, so stainlex
    runs `check`, applies the I001 (import sorting) and F401 (unused import) edits itself, then formats again.
    The edit applier is small, and stainlex owns it. Settings go in through the `Workspace` options, with
    `format.line-ending = "lf"` (M4 task 312, the ruff WASM spike).
  - The WASM API is documented as experimental, which is the reason for the exact pin.
  - **pyright 1.1.399** is the version both lithic-python and anthropic-sdk-python pin, in strict mode (R6). It is
    taken from npm, not PyPI, because it then runs with no Python-side install; it still needs an interpreter to
    resolve third-party imports. The newest npm release (1.1.414 at the retrieval date) is not used, because
    stainlex's output is compared against what Stainless's own pin accepts.
- **S11, mypy.** lithic-python pins `mypy==1.17` and runs it in `scripts/lint`; anthropic-sdk-python does not.
  mypy is pip-only, so it comes from the seeded wheelhouse and is **optional**: the pyright gate alone matches the
  newer Stainless layout, and mypy runs when the wheelhouse holds it. *(Superseded 2026-11-14 by the note below; folded
  in by M5 task 432.)*
  - **Note, 2026-11-14 (M5 task 404, M5 design decision 9, ON-16):** mypy is now **required**, not optional.
    F22 acceptance 5 names pyright and mypy, so both gate the generated package. `pnpm seed:python` seeds
    `mypy==1.17.1` (the 1.17 line) hash-pinned, for both seeded interpreters (CPython 3.9 and 3.14).
  - **Note, 2026-11-15 (M5 task 427):** pyright is seeded by `pnpm seed:pyright`, which installs the npm package
    of `tools/seeds/pyright.txt` into `.cache/pyright` under its own cache key, apart from the wheelhouse. Core
    resolves it as `ToolchainKind.pyright` (`STAINLEX_TOOLCHAIN_PYRIGHT`, else `pyright` on `PATH`); the gate
    defaults the variable to the seeded `index.js` and runs it on Node. L pins `mypy==1.17`, which matches 1.17.0
    only, not the seeded 1.17.1 ([F22 type-check gate](../02-spec/f22-python-typecheck.md)).
- **S12, Go.** The Go directive is a property of the fixture's `go.mod` (1.21 to 1.24.0 across the pinned Go
  fixtures, R7), so each fixture is built at its own directive version, and every fixture is also built at the
  installed 1.27.3 ([D98](../06-decisions/decision-log-phase-2.md)).
  - The Go writer emits gofmt-canonical source, checked by the pinned `gofmt` (D103 item 3). gofmt has no
    compatibility guarantee across Go releases, so its output is treated as toolchain-versioned.
  - `go vet` is the static check. `gofmt` and `go vet` ship with Go, so there is nothing else to pin.
  - CI uses `actions/setup-go` v7.0.0 and runs manually only ([D87](../06-decisions/decision-log-phase-1-m2.md)).
