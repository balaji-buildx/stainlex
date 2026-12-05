---
id: F22
title: Python target, type-check gate notes
status: notes
area: target
phase: 2
depends_on: [F22, F20]
stainless_keys: []
---

# Python target: the type-check gate (M5a task 427)

**Dated note, 2026-12-05 (nox seed, D106 amendment): the `noxfile.py` and pyright blocks below are closed.** Both seeds
have run. The gate passes all 70 cases with 0 pyright and 0 mypy errors on both Pythons, `noxfile.py` included. The
"BLOCKED-ON-SEED" entries below are the history that led to the seed.

Dated notes of gate task 427 (`f22-acceptance-5`), kept out of [Python](f22-python.md) to hold that page under the
400-line budget. Front matter and `stainless_keys` stay on the main page. Evidence letters: I = isaacus-python
`@12b6674`, L = lithic-python `@a345491`, A = anthropic-sdk-python `@40155da`.

**Update 2026-11-15 (task 427).** `test/e2e/m5-python-typecheck.e2e.spec.ts` checks every Python SDK the writer
builds as its own `scripts/lint` does: `mypy .` and `pyright` in the SDK's root, under its `pyproject.toml`, on the
interpreter its `.python-version` pins (3.9), with the Pydantic v2 dev wheels installed offline.

- **What is checked.** 16 of the 29 conformance fixtures are written (each given `targets.python.package_name:
  acme`, as conformance gives it). The other 13 are refused for the shapes gate 425 lists `notWritten`, and are
  listed, not checked.
- **The Anthropic-spec SDK is not written.** The pinned spec (SHA-256 `04225437…`) with the derived
  `stainless.yml` and the `targets.python` block of `compile.stainless.yml` raises 18 refused shapes (sub-resources
  of `messages` and `beta`, the `anthropic-version` parameter sent by the client, an alias of inline objects, a list
  param of union items, naming overrides, an object with properties and a map, and models declared by a
  sub-resource). The e2e asserts the list as `inspect` returns it. The SDK has no error count; F22-5 stays open for
  it until those shapes are written.
- **mypy 1.17.1: 0 errors on all 16 SDKs, apart from `noxfile.py`.** The runtime and writer fixes:
  - `_utils/_compat.py` `is_union`: A's version-branched form (`A _utils/_compat.py:24-29`); the earlier early
    return left the 3.9 branch unreachable.
  - `_utils/_typing.py`: `get_origin(typ) or typ` inline, as A does (`A _utils/_typing.py:25-37,117`), instead of a
    helper typed `-> Any` whose comparisons returned `Any`.
  - `_files.py`: the mapping and sequence branches narrow with `isinstance`. Through the `TypeGuard` helpers mypy
    1.17.1 narrows the union to `Never`, and A's and L's own `_files.py` fail the same way under it. The config's
    `exclude` of `_files.py` (I `pyproject.toml:167-170`) skips discovery only, so the imported module is still
    checked.
  - `_models.py`: the discriminator reader takes the model type `is_basemodel_type` narrows to, as A reads
    `variant.__fields__` (`A _models.py:689`); the iterable validator's container is `type[Any]`.
  - `_utils/_logs.py`: the redaction filter narrows `record.args` with `isinstance(args, Mapping)`.
  - `_response.py`: the parsed body is cast to `R`, where A writes `# type: ignore` (`A _response.py:274-298`).
  - The writer: `_ROOT_SECURITY` is annotated `dict[str, list[str]]`; the OAuth replay repeats the base client's
    three `request` overloads; the OAuth runtime's flight is generic over its event, and a token request refuses an
    unset client ID or secret.
- **`noxfile.py` needs nox (BLOCKED-ON-SEED).** L and I install `nox` as a dev dependency (`L pyproject.toml:58`,
  `I pyproject.toml:57`), and `mypy .` and `pyright` both check `noxfile.py`. The wheelhouse has no nox, so each
  SDK keeps 2 mypy errors there (the import, and the decorator it leaves untyped). The e2e fails naming
  `pnpm seed:python` once every other error is gone. Pinning nox and its dependencies needs their versions and
  hashes, which takes one approved online lookup.
- **pyright 1.1.399 (BLOCKED-ON-SEED).** pyright was never seeded, and no offline copy exists (not in the pnpm
  stores, the npm cache, `PATH` or the wheelhouse; the uv cache holds only the PyPI wrapper 1.1.414, which downloads
  the npm package when it first runs). `pnpm seed:pyright` installs the npm package into `.cache/pyright` (stack
  decisions v3, S10). The gate resolves it through core's `ToolchainService` (`ToolchainKind.pyright`,
  `STAINLEX_TOOLCHAIN_PYRIGHT`, defaulting to the seeded `index.js`, run on Node). Until it is seeded, every pyright
  case fails with `Toolchain/NotFound` and the seed command, and asserts `pyright --version` is 1.1.399 once it runs.
- **mypy version (open).** L pins `mypy==1.17`, which matches 1.17.0 only; task 404 seeded 1.17.1. Whether 1.17.0
  narrows `_files.py` differently is unverified offline.

**Update 2026-12-05 (task 427, after the D106 pyright seed).** The gate now runs on the lowest and the highest seeded
Python (3.9.25 and 3.14.3, `PYTHON_INTERPRETERS`), with the seeded npm pyright 1.1.399 and mypy 1.17.1, over the 16
written fixtures and the Anthropic-spec SDK. O = OneBusAway python-sdk `@b90fe1f`.

- **The Anthropic-spec SDK is written.** Parity rounds 1 and 2 removed its 18 refused shapes, so the e2e asserts it is
  written with no refusal, and checks it like the fixtures. It is **0 pyright / 0 mypy errors on both Pythons**.
- **The environment matches the SDK's own CI.** The SDK is installed in development mode, as `scripts/bootstrap`'s
  `rye sync` or `uv sync` installs it: one `.pth` naming its `src`, which is what hatchling 1.26.3 builds for that
  install (`hatchling/builders/wheel.py:541-552`; building it needs `editables`, which the wheelhouse lacks, so the
  gate writes the file). Calibrated on the pins with the same venv: I's own `_files.py` fails mypy 1.17.1 with 8
  errors when the SDK is not installed, and passes installed. The earlier note's `_files.py` reading (the `TypeGuard`
  helpers narrow to `Never`) was this environment gap, not the code. pyright reports 0 errors on I, and 9 on O, all in
  `noxfile.py`.
- **Runtime and writer fixes, each after a pin.**
  - `_base_client.py`: `retries_taken = 0` before each retry loop (`O _base_client.py:987,1571`); the `cast_to` cast
    carries O's own `# pyright: ignore[reportUnnecessaryCast]` (`O _base_client.py:1142,1726`).
  - `_files.py`: back to the pins' `is_mapping_t` / `is_sequence_t` dispatch (`O _files.py:55-60`), as before
    `fc0d5b17`. pyright strict flagged the `isinstance` form as an unnecessary `isinstance`.
  - `_response.py`: the `cast_to` checks are A's inline conditions (`A _response.py:244-262`), so pyright narrows
    `origin` through them.
  - `_utils/_logs.py`: the redacted query parts are annotated `list[str]`.
  - `_oauth.py` (stainlex only): the token body is narrowed with `is_dict` before it is read.
  - `_streaming.py` (stainlex only): the error helpers are `raise_on_error_property` and `event_error`, without the
    leading underscore. pyright strict reports a private module function that its own file never calls, and the
    JSON Lines decoder reaches them through the module, which pyright does not count.
  - The writer: a union of one member is written as the bare member, as A writes it (`A types/tool_param.py:49`);
    `_client.py` imports the client's error only when it raises it (a required option, or unresolved per-endpoint
    security), and `get_async_library` only when it sends `X-Stainless-Async`.
  - The SDK tests: `build_request` sets its defaults with `setdefault`, and the binary upload mirrors the request
    through O's `mirror_request_content` (`O tests/test_client.py:56,575`).
- **No suppression was invented.** The one ignore added is O's own, on the same line. No `exclude` and no rule was
  changed in the generated `[tool.pyright]` or `[tool.mypy]`.
- **CLOSED 2026-12-05 (nox seeded, gate 70/70): the bullet below is history.**
- **`noxfile.py` is the only error left (BLOCKED-ON-SEED, owner: the user).** No pin excludes it from pyright or mypy
  (`[tool.pyright].exclude` and `[tool.mypy].exclude` in A, I, O, L and openai-python), and I, O, L and openai-python
  install `nox` as a dev dependency (`I pyproject.toml:57`, `O pyproject.toml:57`, `L pyproject.toml:58`). So it is
  checked with nox installed, and nox is not in the wheelhouse: D106 approved the pyright seed but not nox. Each of
  the 16 Rye-form fixtures keeps 9 pyright and 2 mypy errors there, on both Pythons. The uv form writes no
  `noxfile.py`, as A does, so the Anthropic-spec SDK has none. The gate asserts 0 errors outside `noxfile.py` first,
  then fails naming the nox seed. What closes it: approve a nox seed. lumaai's `requirements-dev.lock@6360134` pins
  `nox==2025.11.12` with argcomplete 3.6.3, attrs 25.4.0, colorlog 6.10.1, dependency-groups 1.3.1, humanize 4.13.0,
  packaging 25.0, tomli 2.3.0, virtualenv 20.35.4, distlib 0.4.0, filelock 3.19.1 and platformdirs 4.4.0. The hashes
  need one online lookup. The wheelhouse holds attrs 26.1.0, so attrs needs a ruling.
- **pyright's 3.14 leg.** The SDK's `[tool.pyright]` pins `pythonVersion = "3.9"`, and the gate does not override
  it, so on 3.14 pyright differs only in the installed packages it resolves. mypy has no `python_version` and checks
  each interpreter's own version.
