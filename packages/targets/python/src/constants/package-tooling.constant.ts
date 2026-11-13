/**
 * The Python 3 minor versions the observed SDKs list as classifiers: 3.9 to 3.14
 * (`I pyproject.toml:24-29@12b6674`; openai-python 2.54.0 `pyproject.toml:26-30`, at `03b3ec47`, lists
 * 3.10 to 3.14 under `requires-python = ">= 3.10"`, so a range narrows this list).
 */
export const observedPythonMinors: readonly number[] = [9, 10, 11, 12, 13, 14];

/**
 * The patch release `.python-version` pins, by minor: 3.9.18 (`I .python-version:1@12b6674`,
 * `O .python-version:1@b90fe1f`, `A .python-version:1@40155da`) and 3.10.16
 * (openai-python `.python-version:1@03b3ec47`). Any other minor is written without a patch
 * (`3.12`), which is UNCONFIRMED: no reference pins one.
 */
export const observedPythonPins: ReadonlyMap<number, string> = new Map([
  [9, '3.9.18'],
  [10, '3.10.16'],
]);

/**
 * The ruff `target-version` of the lowest supported minor 9: `py38`, as the observed SDKs write it
 * although they need 3.9 (`I pyproject.toml:216@12b6674`, `A pyproject.toml:227-229@40155da`). openai-python
 * writes `py310` under 3.10 (`pyproject.toml:257@03b3ec47`), so every other minor is `py3<minor>`.
 */
export const observedRuffTargetFor39 = 'py38';

/** The `Brewfile` formula of the Rye form (`I Brewfile:1@12b6674`, `O Brewfile:1@b90fe1f`). */
export const ryeBrewfileLines: readonly string[] = ['brew "rye"', ''];

/** The `Brewfile` formula of the uv form (`A Brewfile:1@40155da`). */
export const uvBrewfileLines: readonly string[] = ['brew "uv"', ''];

/**
 * `noxfile.py`: the one session that runs the tests under Pydantic v1 (`I noxfile.py:1-9@12b6674`,
 * the same in O and openai-python). Only the Rye form has it: the uv form runs the v1 tests from a
 * dependency group (`A pyproject.toml:87-89@40155da`).
 */
export const noxfileLines: readonly string[] = [
  'import nox',
  '',
  '',
  '@nox.session(reuse_venv=True, name="test-pydantic-v1")',
  'def test_pydantic_v1(session: nox.Session) -> None:',
  '    session.install("-r", "requirements-dev.lock")',
  '    session.install("pydantic<2")',
  '',
  '    session.run("pytest", "--showlocals", "--ignore=tests/functional", *session.posargs)',
];
