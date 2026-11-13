/**
 * The lines every `scripts/*` shell script opens with: the shebang, `set -e` and a `cd` to the
 * repository root, so a script runs from any directory (`O scripts/bootstrap:1-5@b90fe1f`, the same in
 * `scripts/format`, `scripts/lint`, `scripts/mock` and `scripts/test`, and in A).
 */
export const scriptOpeningLines: readonly string[] = [
  '#!/usr/bin/env bash',
  '',
  'set -e',
  '',
  'cd "$(dirname "$0")/.."',
  '',
];

/**
 * The optional Homebrew step of `scripts/bootstrap`: on macOS, from a terminal, with a `Brewfile` whose
 * formulae are missing, it asks before running `brew bundle` (`O scripts/bootstrap:7-20@b90fe1f`).
 * `SKIP_BREW=1` skips it. O's `${SKIP_BREW:-}` form is kept over A's bare `$SKIP_BREW`, which fails under
 * `set -u` (`A scripts/bootstrap:7@40155da`).
 */
export const brewBootstrapLines: readonly string[] = [
  `if [ -f "Brewfile" ] && [ "$(uname -s)" = "Darwin" ] && [ "\${SKIP_BREW:-}" != "1" ] && [ -t 0 ]; then`,
  '  brew bundle check >/dev/null 2>&1 || {',
  '    echo -n "==> Install Homebrew dependencies? (y/N): "',
  '    read -r response',
  '    case "$response" in',
  '      [yY][eE][sS]|[yY])',
  '        brew bundle',
  '        ;;',
  '      *)',
  '        ;;',
  '    esac',
  '    echo',
  '  }',
  'fi',
  '',
];

/**
 * The Rye form of `scripts/bootstrap` after the Homebrew step: Rye is told to install through uv, then
 * syncs every feature, which resolves `requirements.lock` and `requirements-dev.lock` on the user's machine
 * (`O scripts/bootstrap:22-27@b90fe1f`, `I scripts/bootstrap:25-27@12b6674`).
 */
export const ryeBootstrapLines: readonly string[] = [
  'echo "==> Installing Python dependencies…"',
  '',
  '# uv makes the installations significantly faster',
  'rye config --set-bool behavior.use-uv=true',
  '',
  'rye sync --all-features',
];

/**
 * The uv form of `scripts/bootstrap` after the Homebrew step: install Python, sync every extra, then
 * export `requirements-dev.lock`, without hashes because pip cannot check them against a `-r` file
 * (`A scripts/bootstrap:22-30@40155da`).
 */
export const uvBootstrapLines: readonly string[] = [
  'echo "==> Installing Python…"',
  'uv python install',
  '',
  'echo "==> Installing Python dependencies…"',
  'uv sync --all-extras',
  '',
  'echo "==> Exporting Python dependencies…"',
  '# --no-hashes is needed because of https://github.com/pypa/pip/issues/4995',
  'uv export -o requirements-dev.lock --no-hashes',
];

/** The Rye form of `scripts/format` after the opening (`O scripts/format:7-8@b90fe1f`). */
export const ryeFormatLines: readonly string[] = [
  'echo "==> Running formatters"',
  'rye run format',
];

/**
 * The uv form of `scripts/format` after the opening: ruff format, ruff fix, ruff format again for the
 * imports the fix stripped, then the docs formatter over the README and every `api.md`
 * (`A scripts/format:7-14@40155da`).
 */
export const uvFormatLines: readonly string[] = [
  'echo "==> Running ruff"',
  'uv run ruff format',
  'uv run ruff check --fix .',
  '# format again to fix any inconsistencies when imports are stripped',
  'uv run ruff format',
  '',
  'echo "==> Formatting docs"',
  'uv run python scripts/utils/ruffen-docs.py README.md $(find . -type f -name api.md)',
];

/**
 * The Rye form of `scripts/lint` after the opening: `--fix` runs the ruff fixer alone, else the whole
 * lint chain; both end by importing the package (`O scripts/lint:7-16@b90fe1f`).
 *
 * @param packageName - the Python package the import check names.
 * @returns the lines.
 */
export const renderRyeLintLines = (packageName: string): string[] => [
  'if [ "$1" = "--fix" ]; then',
  '  echo "==> Running lints with --fix"',
  '  rye run fix:ruff',
  'else',
  '  echo "==> Running lints"',
  '  rye run lint',
  'fi',
  '',
  'echo "==> Making sure it imports"',
  `rye run python -c 'import ${packageName}'`,
];

/**
 * The uv form of `scripts/lint` after the opening: ruff (fixing under `--fix`), pyright, mypy, then the
 * import check (`A scripts/lint:7-21@40155da`).
 *
 * @param packageName - the Python package the import check names.
 * @returns the lines.
 */
export const renderUvLintLines = (packageName: string): string[] => [
  'if [ "$1" = "--fix" ]; then',
  '  echo "==> Running ruff with --fix"',
  '  uv run ruff check . --fix',
  'else',
  '  echo "==> Running ruff"',
  '  uv run ruff check .',
  'fi',
  '',
  'echo "==> Running pyright"',
  'uv run pyright',
  '',
  'echo "==> Running mypy"',
  'uv run mypy .',
  '',
  'echo "==> Making sure it imports"',
  `uv run python -c 'import ${packageName}'`,
];
