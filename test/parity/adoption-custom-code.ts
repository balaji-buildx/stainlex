import { spawnSync } from 'node:child_process';
import { cpSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';

import { parseDocument } from 'yaml';

import type { ICustomCodeDiff } from './interfaces/i-custom-code-diff.js';
import type { ICustomCodeSource } from './interfaces/i-custom-code-source.js';
import { repositoryRoot } from './parity-run-support.js';

/** The committed synthetic custom-code overlays, one directory per language (task 641). */
const overlayRoot = join(repositoryRoot, 'test/fixtures/adoption/custom-code-overlay');

/** The overlay's own description, never copied into N0. */
const overlayFile = 'overlay.yml';

/** Git's own directory in a checkout, never searched: a Go module's source root is the checkout's root. */
const gitDirectory = '.git';

/**
 * Lays an adoption fixture's custom code over G0's tree in a working directory: the real C0
 * directories, the overlay's files, its generated-line edit and its README line.
 *
 * @param workingPath - the checkout, holding G0's tree.
 * @param source - where the custom code comes from.
 * @throws Error when the generated-line edit finds no line to edit.
 */
export function layCustomCode(workingPath: string, source: ICustomCodeSource): void {
  for (const directory of source.realDirectories) {
    cpSync(join(source.pinnedTree, directory), join(workingPath, directory), { recursive: true });
  }
  const overlayDirectory = join(overlayRoot, source.overlayLanguage);
  for (const file of listFiles(overlayDirectory)) {
    if (file !== overlayFile) {
      cpSync(join(overlayDirectory, file), join(workingPath, file));
    }
  }
  const overlay = parseDocument(readFileSync(join(overlayDirectory, overlayFile), 'utf8'));
  const directory = String(overlay.getIn(['generatedLine', 'directory']));
  const suffix = String(overlay.getIn(['generatedLine', 'suffix']));
  const after = overlay.getIn(['generatedLine', 'after']);
  editGeneratedLine(
    join(workingPath, directory),
    source.anchorDescription,
    suffix,
    typeof after === 'string' ? after : null,
  );
  const operationDirectory = String(overlay.getIn(['operationFileLine', 'directory']));
  // `{path}` is the anchor operation's path as the spec writes it; `{relativePath}` drops its
  // leading `/`, as a Go writer's `path := "…"` does.
  const pathText = String(overlay.getIn(['operationFileLine', 'pathPattern']))
    .replace('{path}', source.anchorOperationPath)
    .replace('{relativePath}', source.anchorOperationPath.replace(/^\//u, ''));
  editFirstLine(
    join(workingPath, operationDirectory),
    pathText,
    String(overlay.getIn(['operationFileLine', 'suffix'])),
  );
  const readmePath = join(workingPath, 'README.md');
  const readme = readFileSync(readmePath, 'utf8');
  writeFileSync(readmePath, `${readme.trimEnd()}\n\n${String(overlay.get('readmeLine'))}\n`);
}

/**
 * Appends a suffix to the first line, in sorted path order under a directory, that holds a text;
 * with `after`, to the first such line after the first line holding `after`, in the first file
 * holding `after`.
 *
 * @param directory - where to look.
 * @param text - the text the line holds.
 * @param suffix - what to append.
 * @param after - the text of a line the edited line must follow, or `null` for none.
 * @throws Error when no line holds the text, or none after `after`.
 */
function editGeneratedLine(
  directory: string,
  text: string,
  suffix: string,
  after: string | null,
): void {
  const [path, lines] = findFileHolding(directory, after ?? text);
  const start = after === null ? 0 : lines.findIndex((line) => line.includes(after));
  const index = lines.findIndex((line, position) => position >= start && line.includes(text));
  if (index === -1) {
    throw new Error(`no line of ${path} after "${after ?? ''}" holds "${text}"`);
  }
  lines[index] = `${lines[index] ?? ''}${suffix}`;
  writeFileSync(path, lines.join('\n'));
}

/**
 * Appends a suffix to the first line of the first file, in sorted path order under a directory,
 * whose text holds a text.
 *
 * @param directory - where to look.
 * @param text - the text the file holds.
 * @param suffix - what to append.
 * @throws Error when no file holds the text.
 */
function editFirstLine(directory: string, text: string, suffix: string): void {
  const [path, lines] = findFileHolding(directory, text);
  lines[0] = `${lines[0] ?? ''}${suffix}`;
  writeFileSync(path, lines.join('\n'));
}

/**
 * Finds the first file, in sorted path order under a directory, whose text holds a text.
 *
 * @param directory - where to look.
 * @param text - the text.
 * @returns the file's path and its lines.
 * @throws Error when no file holds the text.
 */
function findFileHolding(directory: string, text: string): [string, string[]] {
  for (const file of listFiles(directory)) {
    const path = join(directory, file);
    const content = readFileSync(path, 'utf8');
    if (content.includes(text)) {
      return [path, content.split('\n')];
    }
  }
  throw new Error(`no generated file under ${directory} holds "${text}"`);
}

/**
 * Lists a directory's files recursively, relative to it, with `/` separators, sorted.
 *
 * @param directory - the directory.
 * @returns the files.
 */
function listFiles(directory: string): string[] {
  return readdirSync(directory, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => relative(directory, join(entry.parentPath, entry.name)).replaceAll('\\', '/'))
    .filter((path) => !path.startsWith(`${gitDirectory}/`))
    .sort();
}

/**
 * Reads the custom code between two refs as `git diff -U0` shows it, file by file, leaving out the
 * excluded paths.
 *
 * @param repositoryPath - the repository.
 * @param from - the generated side (G0, or `generated`).
 * @param to - the integrated side (N0, or `next`).
 * @param excludedPaths - paths left out of the comparison.
 * @returns each changed file's added and removed lines, sorted by path.
 */
export function readCustomCode(
  repositoryPath: string,
  from: string,
  to: string,
  excludedPaths: readonly string[],
): ICustomCodeDiff[] {
  const child = spawnSync(
    'git',
    [
      '-c',
      'core.autocrlf=false',
      'diff',
      '-U0',
      '--no-color',
      '--no-ext-diff',
      '--no-renames',
      from,
      to,
      '--',
      '.',
      ...excludedPaths.map((path) => `:(exclude)${path}`),
    ],
    { cwd: repositoryPath, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 },
  );
  if (child.status !== 0) {
    throw new Error(`git diff ${from} ${to} failed: ${child.stderr}`);
  }
  return parseZeroContextDiff(child.stdout);
}

/**
 * Parses a `git diff -U0` into each file's added and removed lines.
 *
 * @param diff - the diff's text.
 * @returns the files, sorted by path.
 */
function parseZeroContextDiff(diff: string): ICustomCodeDiff[] {
  const files: ICustomCodeDiff[] = [];
  let current: ICustomCodeDiff | null = null;
  for (const line of diff.split('\n')) {
    if (line.startsWith('diff --git ')) {
      current = { path: line.slice(line.lastIndexOf(' b/') + 3), addedLines: [], removedLines: [] };
      files.push(current);
    } else if (current !== null && line.startsWith('+') && !line.startsWith('+++ ')) {
      current.addedLines.push(line.slice(1));
    } else if (current !== null && line.startsWith('-') && !line.startsWith('--- ')) {
      current.removedLines.push(line.slice(1));
    }
  }
  return files.sort((left, right) => left.path.localeCompare(right.path));
}

/**
 * Counts C0's added lines that a later custom-code diff no longer adds, file by file, as a multiset:
 * the custom-code lines a regeneration lost.
 *
 * @param before - C0.
 * @param after - the diff after a regeneration.
 * @returns the number of lost lines.
 */
export function countLostLines(
  before: readonly ICustomCodeDiff[],
  after: readonly ICustomCodeDiff[],
): number {
  return before.reduce((lost, file) => {
    const remaining = [...(after.find(({ path }) => path === file.path)?.addedLines ?? [])];
    return (
      lost +
      file.addedLines.filter((line) => {
        const index = remaining.indexOf(line);
        if (index === -1) {
          return true;
        }
        remaining.splice(index, 1);
        return false;
      }).length
    );
  }, 0);
}
