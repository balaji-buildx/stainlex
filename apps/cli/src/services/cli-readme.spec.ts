import { readFileSync } from 'node:fs';

import type { IStainlexCore } from '@stainlex/core';
import { describe, expect, it } from 'vitest';

import { CliProgramService } from './cli-program.service.js';
import {
  CapturingReporter,
  FakeHostProcess,
  uncalledWorkspaceWatchAndConformanceMethods,
} from './cli-program.spec-support.js';
import { ExitCodeService } from './exit-code.service.js';

const readme = readFileSync(new URL('../../README.md', import.meta.url), 'utf8');
const repositoryReadme = readFileSync(new URL('../../../../README.md', import.meta.url), 'utf8');

/**
 * Prints the help of one command line and returns the commands it lists.
 *
 * @param args - the arguments before `--help`; none prints the program's own help.
 * @returns the names under the help's `Commands:` heading.
 */
async function listRegisteredCommands(args: readonly string[]): Promise<string[]> {
  const stainlexCore: IStainlexCore = {
    ...uncalledWorkspaceWatchAndConformanceMethods,
    version: '9.9.9',
    build: () => Promise.reject(new Error('unexpected')),
    lint: () => Promise.reject(new Error('unexpected')),
    transformSpec: () => Promise.reject(new Error('unexpected')),
    configSchema: {},
    stop: () => Promise.resolve(),
    kill: () => undefined,
  };
  const reporter = new CapturingReporter();
  await new CliProgramService(
    () => stainlexCore,
    reporter,
    new ExitCodeService(),
    new FakeHostProcess(),
  ).run(['node', 'stainlex', ...args, '--help'], '/work');
  const [, listing = ''] = reporter.stdout.split('Commands:');
  return [...listing.matchAll(/^ {2}(\w[\w-]*)/gmu)].map(([, name = '']) => name);
}

describe('the npm README', () => {
  it('links only absolute URLs', () => {
    const targets = [...readme.matchAll(/\]\(([^)]+)\)|<(https?:[^>]+)>/gu)].map(
      (match) => match[1] ?? match[2] ?? '',
    );

    expect(targets.length).toBeGreaterThan(0);
    for (const target of targets) {
      expect(target).toMatch(/^https:\/\//u);
    }
    expect(readme).not.toMatch(/\]\((?!https:\/\/)/u);
  });

  it('links SECURITY.md from both READMEs', () => {
    expect(repositoryReadme).toContain('](SECURITY.md)');
    expect(readme).toContain('](https://github.com/balaji-buildx/stainlex/blob/main/SECURITY.md)');
  });

  it('documents the cosign identity of the release workflow run on a version tag', () => {
    for (const text of [repositoryReadme, readme]) {
      expect(text).toMatch(/--certificate-identity "[^"]*\/release\.yml@refs\/tags\/v</u);
    }
  });

  it('names only commands the CLI registers', async () => {
    const programCommands = await listRegisteredCommands([]);
    const monitorCommands = await listRegisteredCommands(['monitor']);
    const mentions = [...readme.matchAll(/(?:^|`)stainlex (monitor )?([a-z][\w-]*)/gmu)]
      .filter(([, , name]) => name !== 'setup')
      .map(([, group, name = '']) => ({ isMonitor: group !== undefined, name }));

    expect(mentions.length).toBeGreaterThan(0);
    for (const { isMonitor, name } of mentions) {
      const registered = isMonitor ? monitorCommands : programCommands;
      expect(registered, `stainlex ${isMonitor ? 'monitor ' : ''}${name}`).toContain(name);
    }
  });
});
