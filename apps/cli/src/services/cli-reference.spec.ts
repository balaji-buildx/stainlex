import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import {
  generatedEnd,
  generatedStart,
  planPages,
  renderCommandBlock,
  replaceGeneratedBlock,
  toPageFileName,
} from '../../tools/cli-reference-render.mjs';
import { cliCommandGroups } from '../constants/cli-command-groups.constant.js';
import type { ICliCommandDoc } from '../interfaces/i-cli-command-doc.js';
import {
  CapturingReporter,
  createCliProgramServiceOverUncalledCore,
} from './cli-program.spec-support.js';

const repositoryRoot = fileURLToPath(new URL('../../../../', import.meta.url));
const cliDocsDirectory = join(repositoryRoot, 'docs', 'cli');
const program = createCliProgramServiceOverUncalledCore(new CapturingReporter());
const commands = program.describeCommands();
const globalOptions = program.describeGlobalOptions();
const commandsByPath = new Map(commands.map((command) => [command.path, command]));
const globalFlagNames = new Set(globalOptions.map((option) => option.long));
const flagPattern = /(?<![\w-])--[a-z][\w-]*/gu;
const commandMentionPattern = /(?:^|`)(?:\$ )?stainlex ((?:[a-z][\w-]* ?)+)/gmu;

/**
 * Every markdown page under `docs/cli`, as a path relative to it.
 */
function listCliPages(): string[] {
  return readdirSync(cliDocsDirectory, { recursive: true, encoding: 'utf8' })
    .filter((path) => path.endsWith('.md'))
    .map((path) => path.split(sep).join('/'))
    .sort();
}

/**
 * A page's text with its generated block removed: the hand-written part, which no generator checks.
 */
function readHandWrittenText(page: string): string {
  const text = readFileSync(join(cliDocsDirectory, page), 'utf8');
  const start = text.indexOf(generatedStart);
  const end = text.indexOf(generatedEnd);
  return start === -1 || end === -1
    ? text
    : text.slice(0, start) + text.slice(end + generatedEnd.length);
}

/**
 * The flags a page may name: its command's own, its subcommands' and the global flags; for a page
 * that is not a command's, every command's.
 */
function listKnownFlags(page: string): Set<string> {
  const path = page.startsWith('commands/') ? page.slice(9, -3) : undefined;
  const pageCommands = commands.filter(
    (command) =>
      path === undefined ||
      toPageFileName(command.path) === `${path}.md` ||
      toPageFileName(command.path).startsWith(`${path}-`),
  );
  return new Set([
    ...globalFlagNames,
    ...pageCommands.flatMap((command) => command.options.map((option) => option.long)),
  ]);
}

/**
 * Whether `words`, as written after `stainlex `, name a registered command, and for a command with
 * subcommands, a registered one of them.
 */
function isRegisteredCommandLine(words: readonly string[]): boolean {
  let command: ICliCommandDoc | undefined;
  for (const word of words) {
    const path = [command?.path, word].filter((part) => part !== undefined).join(' ');
    const next = commandsByPath.get(path);
    if (next === undefined) {
      return command?.subcommands.length === 0;
    }
    command = next;
  }
  return command !== undefined;
}

describe('the CLI reference', () => {
  it('has a page for every registered command', () => {
    expect(commands.length).toBeGreaterThan(0);
    for (const command of commands) {
      const page = join(cliDocsDirectory, 'commands', toPageFileName(command.path));
      expect(existsSync(page), `docs/cli/commands/${toPageFileName(command.path)}`).toBe(true);
    }
  });

  it('has no page for a command that is not registered', () => {
    const registered = new Set(commands.map((command) => toPageFileName(command.path)));
    const pages = readdirSync(join(cliDocsDirectory, 'commands')).filter(
      (name) => name !== 'index.md',
    );

    expect(pages.filter((name) => !registered.has(name))).toEqual([]);
  });

  it('keeps every generated block current (run pnpm docs:cli)', () => {
    for (const page of planPages(commands, globalOptions, cliCommandGroups)) {
      const file = join(repositoryRoot, ...page.relativePath.split('/'));
      const text = readFileSync(file, 'utf8');

      expect(replaceGeneratedBlock(text, page.block, page.relativePath), page.relativePath).toBe(
        text,
      );
    }
  });

  it('puts every registered command in exactly one group, and names no command that is not registered', () => {
    const grouped = cliCommandGroups.flatMap((group) => group.commands);

    expect(
      commands.map((command) => command.path).filter((path) => !grouped.includes(path)),
    ).toEqual([]);
    expect(grouped.filter((path) => !commandsByPath.has(path))).toEqual([]);
    expect(grouped.filter((path, index) => grouped.indexOf(path) !== index)).toEqual([]);
  });

  it('prints no default for an option whose default is null or unset', () => {
    const [command] = commands;
    const option = { ...globalOptions[1], flags: '--x <y>', long: '--x', description: 'x' };
    const block = (defaultValue: null | undefined): string =>
      renderCommandBlock(
        { ...command, options: [{ ...option, defaultValue }] } as ICliCommandDoc,
        globalOptions,
        commandsByPath,
      );

    expect(block(null)).not.toContain('default:');
    expect(block(undefined)).not.toContain('default:');
    for (const page of planPages(commands, globalOptions, cliCommandGroups)) {
      expect(page.block, page.relativePath).not.toMatch(/default: `?(null|undefined)/u);
    }
  });

  it('names only flags that exist outside the generated blocks', () => {
    for (const page of listCliPages()) {
      const known = listKnownFlags(page);
      const flags = readHandWrittenText(page).match(flagPattern) ?? [];

      for (const flag of flags) {
        expect(
          known,
          `${relative(repositoryRoot, join(cliDocsDirectory, page))}: ${flag}`,
        ).toContain(flag);
      }
    }
  });

  it('names only commands the CLI registers', () => {
    for (const page of listCliPages()) {
      const mentions = [...readHandWrittenText(page).matchAll(commandMentionPattern)];

      for (const [, text = ''] of mentions) {
        const words = text.trim().split(' ');
        expect(isRegisteredCommandLine(words), `${page}: stainlex ${text.trim()}`).toBe(true);
      }
    }
  });
});
