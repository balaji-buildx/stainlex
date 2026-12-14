// Renders the generated parts of the CLI reference (`docs/cli/`) from the command records
// `CliProgramService.describeCommands()` returns, and keeps them current on disk.
//
// Only the text between `<!-- generated:start -->` and `<!-- generated:end -->` is ever written to
// an existing page; everything outside the markers is hand-written (F42). A page that does not
// exist is created as a skeleton with front-matter, the marker block and empty hand-written
// headings. Output is deterministic: registration order, LF line endings, no wrapping.

import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

/** Opens the generated block of a page. */
export const generatedStart = '<!-- generated:start -->';
/** Closes the generated block of a page. */
export const generatedEnd = '<!-- generated:end -->';
/** The hand-written headings a command page starts with, each followed by a TODO line. */
const handWrittenHeadings = ['Rules', 'Examples', 'Exit codes', 'See also'];

/**
 * The file name of a command's page, for example `monitor import runscope` is `monitor-import-runscope.md`.
 *
 * @param {string} path the command's full path
 * @returns {string} the file name
 */
export function toPageFileName(path) {
  return `${path.replaceAll(' ', '-')}.md`;
}

/**
 * The default of an option as the page prints it, or nothing for an unset default, `false` and an
 * empty list.
 *
 * @param {import('../src/interfaces/i-cli-option-doc.js').ICliOptionDoc} option
 * @returns {string | undefined} the text after `default: `
 */
function describeDefault(option) {
  if (option.defaultDescription !== undefined) {
    return option.defaultDescription;
  }
  const { defaultValue } = option;
  const isUnset = defaultValue === undefined || defaultValue === null || defaultValue === false;
  const isEmptyList = Array.isArray(defaultValue) && defaultValue.length === 0;
  return isUnset || isEmptyList ? undefined : `\`${String(defaultValue)}\``;
}

/**
 * One option as a loose list item: its flags on their own line, then the description with the
 * default, then the choices and whether it is required, each as a paragraph.
 *
 * @param {import('../src/interfaces/i-cli-option-doc.js').ICliOptionDoc} option
 * @returns {string[]} the item's lines
 */
function renderOption(option) {
  const defaultText = describeDefault(option);
  const hasDefaultInText = option.description.includes('(default');
  const description = [
    option.description,
    defaultText === undefined || hasDefaultInText ? '' : ` (default: ${defaultText})`,
  ].join('');
  const paragraphs = [
    description,
    option.choices === undefined ? '' : `Choices: ${option.choices.join(', ')}`,
    option.mandatory ? 'Required' : '',
    option.builtIn ? 'Built in to commander.' : '',
  ].filter((paragraph) => paragraph !== '');
  return [`- \`${option.flags}\``, ...paragraphs.flatMap((paragraph) => ['', `  ${paragraph}`])];
}

/**
 * The flags list: one entry per option.
 *
 * @param {readonly import('../src/interfaces/i-cli-option-doc.js').ICliOptionDoc[]} options
 * @returns {string[]} the section's lines, or none when there are no options
 */
function renderFlags(options) {
  return options.length === 0
    ? []
    : ['**Flags**', '', ...options.flatMap((option) => [...renderOption(option), ''])];
}

/**
 * The usage line: the program, the command path, its arguments, and `[flags]`.
 *
 * @param {import('../src/interfaces/i-cli-command-doc.js').ICliCommandDoc} command
 * @returns {string} the line
 */
function renderUsage(command) {
  const argumentNames = command.arguments.map((argument) => {
    const name = argument.variadic ? `${argument.name}...` : argument.name;
    return argument.required ? `<${name}>` : `[${name}]`;
  });
  const parts = [
    'stainlex',
    command.path,
    ...(command.subcommands.length > 0 ? ['<command>'] : []),
    ...argumentNames,
    ...(command.options.length > 0 || command.subcommands.length === 0 ? ['[flags]'] : []),
  ];
  return parts.join(' ');
}

/**
 * The generated block of a command page (without the markers): usage, arguments, subcommands,
 * flags and the pointer to the global flags.
 *
 * @param {import('../src/interfaces/i-cli-command-doc.js').ICliCommandDoc} command
 * @param {readonly import('../src/interfaces/i-cli-option-doc.js').ICliOptionDoc[]} globalOptions
 * @param {ReadonlyMap<string, import('../src/interfaces/i-cli-command-doc.js').ICliCommandDoc>} commandsByPath
 * @returns {string} the block, ending in a newline
 */
export function renderCommandBlock(command, globalOptions, commandsByPath) {
  const argumentLines = command.arguments.map(
    (argument) => `- \`${argument.name}\`: ${argument.description}`,
  );
  const subcommandLines = command.subcommands.map(
    (path) =>
      `- [\`stainlex ${path}\`](${toPageFileName(path)}): ${commandsByPath.get(path)?.description ?? ''}`,
  );
  const globalNames = globalOptions
    .filter((option) => option.long !== '--version')
    .map((option) => `\`${option.long}\``)
    .join(', ');
  const lines = [
    '**Usage**',
    '',
    '```sh',
    renderUsage(command),
    '```',
    '',
    ...(argumentLines.length > 0 ? ['**Arguments**', '', ...argumentLines, ''] : []),
    ...(subcommandLines.length > 0 ? ['**Subcommands**', '', ...subcommandLines, ''] : []),
    ...renderFlags(command.options),
    '**Global flags**',
    '',
    `Every command also takes the [global flags](../global-flags.md): ${globalNames}.`,
  ];
  return `${lines.join('\n')}\n`;
}

/**
 * The generated block of `global-flags.md` (without the markers).
 *
 * @param {readonly import('../src/interfaces/i-cli-option-doc.js').ICliOptionDoc[]} globalOptions
 * @returns {string} the block, ending in a newline
 */
export function renderGlobalFlagsBlock(globalOptions) {
  return `${renderFlags(globalOptions).join('\n').trimEnd()}\n`;
}

/**
 * The command map: one row per command, linking its page.
 *
 * @param {readonly import('../src/interfaces/i-cli-command-doc.js').ICliCommandDoc[]} commands
 * @param {string} linkPrefix what the page's links to command pages start with
 * @returns {string} the block, ending in a newline
 */
export function renderCommandMapBlock(commands, linkPrefix) {
  const rows = commands.map((command) => {
    const text = command.description.replaceAll('|', '\\|');
    return `| [\`stainlex ${command.path}\`](${linkPrefix}${toPageFileName(command.path)}) | ${text} |`;
  });
  return `${['| Command | What it does |', '|---|---|', ...rows].join('\n')}\n`;
}

/**
 * A new page: front-matter, the heading, the marker block and the given hand-written part.
 *
 * @param {{ title: string, description: string, order: number, block: string, body: string }} page
 * @returns {string} the page's text
 */
function renderSkeleton(page) {
  return [
    '---',
    `title: ${page.title}`,
    `description: ${JSON.stringify(page.description)}`,
    `order: ${page.order}`,
    '---',
    '',
    `# ${page.title}`,
    '',
    generatedStart,
    page.block.trimEnd(),
    generatedEnd,
    '',
    page.body.trimEnd(),
    '',
  ].join('\n');
}

/**
 * The hand-written headings of a new command page, each with the TODO the prose lanes replace.
 *
 * @returns {string} the headings and TODO lines
 */
function renderCommandBody() {
  return handWrittenHeadings
    .map((heading) => `## ${heading}\n\nTODO: write this section.\n`)
    .join('\n');
}

/**
 * Every page the generator owns a block of, with the block and a skeleton for a missing page.
 *
 * @param {readonly import('../src/interfaces/i-cli-command-doc.js').ICliCommandDoc[]} commands
 * @param {readonly import('../src/interfaces/i-cli-option-doc.js').ICliOptionDoc[]} globalOptions
 * @returns {{ relativePath: string, block: string, skeleton: string }[]} the pages, POSIX paths under the repository
 */
export function planPages(commands, globalOptions) {
  const commandsByPath = new Map(commands.map((command) => [command.path, command]));
  const commandPages = commands.map((command, index) => {
    const block = renderCommandBlock(command, globalOptions, commandsByPath);
    return {
      relativePath: `docs/cli/commands/${toPageFileName(command.path)}`,
      block,
      skeleton: renderSkeleton({
        title: `stainlex ${command.path}`,
        description: command.description,
        order: index + 1,
        block,
        body: renderCommandBody(),
      }),
    };
  });
  const globalBlock = renderGlobalFlagsBlock(globalOptions);
  const indexBlock = renderCommandMapBlock(commands, 'commands/');
  const mapBlock = renderCommandMapBlock(commands, '');
  return [
    {
      relativePath: 'docs/cli/index.md',
      block: indexBlock,
      skeleton: renderSkeleton({
        title: 'stainlex CLI reference',
        description: 'Every stainlex command and flag, generated from the command line itself.',
        order: 1,
        block: indexBlock,
        body: '## Topics\n\n- [Global flags](global-flags.md)\n- [Commands](commands/index.md)\n\nTODO: list the other topic pages and the later-phase commands.\n',
      }),
    },
    {
      relativePath: 'docs/cli/global-flags.md',
      block: globalBlock,
      skeleton: renderSkeleton({
        title: 'Global flags',
        description: 'The flags every stainlex command takes, before or after the command.',
        order: 2,
        block: globalBlock,
        body: 'TODO: write how the global flags combine with command flags.\n',
      }),
    },
    {
      relativePath: 'docs/cli/commands/index.md',
      block: mapBlock,
      skeleton: renderSkeleton({
        title: 'stainlex commands',
        description: 'One page per stainlex command.',
        order: 1,
        block: mapBlock,
        body: '',
      }),
    },
    ...commandPages,
  ];
}

/**
 * Replaces the text between the markers of an existing page.
 *
 * @param {string} text the page's text
 * @param {string} block the new generated block
 * @param {string} relativePath the page, for the error
 * @returns {string} the page with its generated block replaced
 * @throws {Error} when the page lacks either marker.
 */
export function replaceGeneratedBlock(text, block, relativePath) {
  const start = text.indexOf(generatedStart);
  const end = text.indexOf(generatedEnd);
  if (start === -1 || end === -1 || end < start) {
    throw new Error(`${relativePath}: the generated:start and generated:end markers are missing.`);
  }
  return `${text.slice(0, start + generatedStart.length)}\n${block.trimEnd()}\n${text.slice(end)}`;
}

/**
 * Brings every page's generated block up to date, or only reports the stale ones.
 *
 * @param {string} root the repository root the pages live under
 * @param {readonly { relativePath: string, block: string, skeleton: string }[]} pages from {@link planPages}
 * @param {boolean} isCheck when true, nothing is written
 * @returns {Promise<string[]>} the pages that were stale or missing
 */
export async function syncPages(root, pages, isCheck) {
  const stale = [];
  for (const page of pages) {
    const file = join(root, ...page.relativePath.split('/'));
    const current = existsSync(file) ? await readFile(file, 'utf8') : undefined;
    const next =
      current === undefined
        ? page.skeleton
        : replaceGeneratedBlock(current, page.block, page.relativePath);
    if (next !== current) {
      stale.push(page.relativePath);
      if (!isCheck) {
        await mkdir(dirname(file), { recursive: true });
        await writeFile(file, next);
      }
    }
  }
  return stale;
}
