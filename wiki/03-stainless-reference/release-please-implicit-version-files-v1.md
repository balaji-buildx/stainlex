---
title: release-please implicit version files, python and node (v1)
sources:
  - https://github.com/googleapis/release-please/tree/ea20bc261acd75149f0be90890bb9c90e681eea7
retrieved: 2026-12-05
---

# release-please implicit version files (task 597-Q, 2026-12-05)

Sibling of [release workflow observed](release-workflow-observed-v1.md), §9 (note).

`strategies/python.ts`, `strategies/node.ts` and the updaters they call are now pinned at `ea20bc26` (the
`release-please-ea20bc26` fixture's include list, fetched with `pnpm reference:fetch`; no earlier pin moved).
Citations are `src/<file>:<line>@ea20bc26`.

| `release-type` | Files bumped without an `extra-files` entry | Source |
|---|---|---|
| `node` | `package-lock.json` and `npm-shrinkwrap.json`: top-level `version`, plus `packages[""].version` when `lockfileVersion` is 2 or 3 | `strategies/node.ts:36-46`; `updaters/node/package-lock-json.ts:39-50` |
| `node` | `samples/package.json`: `dependencies[<name in package.json>]` becomes `^<version>`, only when it is present | `strategies/node.ts:48-55`; `updaters/node/samples-package-json.ts:44-55` |
| `node` | `package.json`: `version` set to the new version | `strategies/node.ts:67-74`; `updaters/node/package-json.ts:51-54` |
| `python` | `setup.cfg`: first `version = X.Y.Z[-word]` | `strategies/python.ts:68-74`; `updaters/python/setup-cfg.ts:27-30` |
| `python` | `setup.py`: first quoted `version = "X.Y.Z[-word]"` | `strategies/python.ts:76-82`; `updaters/python/setup-py.ts:27-30` |
| `python` | `pyproject.toml`: `version` of the `[project]` table, else `[tool.poetry]`; a `dynamic` version is skipped with a warning | `strategies/python.ts:84-104`; `updaters/python/pyproject-toml.ts:51-73` |
| `python` | `<name>/__init__.py` and `src/<name>/__init__.py` for the project name and its `-` to `_` spelling: `__version__ = "X.Y.Z[-word]"` | `strategies/python.ts:106-121`; `updaters/python/python-file-with-version.ts:26-31` |
| `python` | every `version.py` found in the repository, same pattern | `strategies/python.ts:123-138` |

Not settled by the pin, so not written: `replaceTomlValue` (`util/toml-edit`, how the TOML edit keeps its layout),
`ChangelogJson` (the machine-readable `changelog.json`, `python.ts:140-154`, `node.ts:76-89`), the Python
`component` that names the project when `pyproject.toml` has none (`python.ts:88`), and the `go` strategy.
Version dependency updates in `package.json` and the lock files read a `versionsMap`, which is empty for one
package (`strategies/base.ts:576-580`). Every cached Python SDK carries the released version in `pyproject.toml` (the F38 page's 597-P note), which the `python` strategy's unconditional `pyproject.toml` update explains.

