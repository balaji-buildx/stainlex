import type { IOutputFile } from '../interfaces/i-output-file.js';
import { buildCommentBlock } from './comment-block.constant.js';

/** The comment marker of a shell script, which `settings.file_header` is written behind. */
const shellCommentMarker = '#';

/** The first line of a script that names its interpreter. */
const shebangPrefix = '#!';

/**
 * The lines every generated `scripts/*` shell script opens with: the shebang, `set -e` and a `cd` to
 * the repository root, so a script runs from any directory. The Python and Go templates share them
 * (Python: `O scripts/bootstrap:1-5@b90fe1f` and A; Go: `O scripts/bootstrap:1-5@f279718`, the same in
 * `format`, `lint`, `mock` and `test`, and in A and K).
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
 * formulae are missing, it asks before running `brew bundle` (Python `O scripts/bootstrap:7-20@b90fe1f`;
 * Go `O scripts/bootstrap:7-20@f279718`, `A scripts/bootstrap:7-34@80df704`). `SKIP_BREW=1` skips it.
 * O's `${SKIP_BREW:-}` form is kept over Python A's bare `$SKIP_BREW`, which fails under `set -u`
 * (`A scripts/bootstrap:7@40155da`).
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
 * Writes one generated shell script: the opening every script shares, then its own lines, executable,
 * so the scripts that call one another, and a CI file, run it directly.
 *
 * @param path - the script's path in the SDK, for example `scripts/lint`.
 * @param lines - the script's lines after the opening.
 * @returns the file.
 */
export const buildShellScript = (path: string, lines: readonly string[]): IOutputFile => ({
  path,
  content: `${[...scriptOpeningLines, ...lines].join('\n')}\n`,
  isExecutable: true,
});

/**
 * Writes `settings.file_header` at the top of a generated script as `#` comments, as the TypeScript
 * target's scripts carry it. The observed scripts carry no banner, so the generated-file line is not
 * written.
 *
 * @param file - a script.
 * @param fileHeader - `settings.file_header`, or `null` when the config sets none.
 * @returns the script unchanged when there is no header. Otherwise the header block: after the shebang
 *   when the first line is one, so the interpreter still finds it, else first.
 */
export const stampScriptFileHeader = (
  file: IOutputFile,
  fileHeader: string | null,
): IOutputFile => {
  const block = buildCommentBlock(fileHeader, shellCommentMarker);
  if (block === '') {
    return file;
  }
  if (!file.content.startsWith(shebangPrefix)) {
    return { ...file, content: `${block}\n${file.content}` };
  }
  const [shebang = '', ...body] = file.content.split('\n');
  return {
    ...file,
    content: `${shebang}\n\n${block}\n${body.join('\n').replace(/^\n+/, '')}`,
  };
};
