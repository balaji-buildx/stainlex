import { symlinkSync } from 'node:fs';
import { join } from 'node:path';

import { YamlSourceService } from '@stainlex/source-positions';
import { describe, expect, it } from 'vitest';

import { createCheckFileLoader } from '../check-file-loader.wiring.js';
import type { IBundledFile } from '../interfaces/i-bundled-file.js';
import { AjvCompilingValidatorSource } from './ajv-compiling.validator-source.js';
import { writeMonitorDirectory } from './check-file-loader.spec-support.js';
import { InMemoryMonitorFileSource } from './in-memory.monitor-file-source.js';
import { NodeMonitorFileSource } from './node.monitor-file-source.js';

const check = (name: string): string => `name: ${name}
steps:
  - request: { method: GET, path: /owners }
`;

describe('InMemoryMonitorFileSource', () => {
  it('lists in-memory paths sorted', () => {
    const source = new InMemoryMonitorFileSource([
      { path: 'm/b.monitor.yml', text: 'b' },
      { path: 'm/a.monitor.yml', text: 'a' },
      { path: 'other/c.monitor.yml', text: 'c' },
    ]);
    expect(source.listFiles('m')).toEqual(['m/a.monitor.yml', 'm/b.monitor.yml']);
  });

  it('throws as the file system would for a missing file or directory', () => {
    const source = new InMemoryMonitorFileSource([]);
    expect(() => source.readFile('m/x.yml')).toThrow(/ENOENT/);
    expect(() => source.listFiles('m')).toThrow(/ENOENT/);
    expect(source.exists('m/x.yml')).toBe(false);
  });

  it('loads the same checks from memory as from disk', () => {
    const directory = writeMonitorDirectory({
      'b.monitor.yml': check('b'),
      'sub/a.monitor.yml': check('a'),
      'environments.yml': 'environments:\n  prod:\n    baseUrl: https://example.com\n',
      'bad.monitor.yml': 'name: [oops\n',
    });
    const disk = new NodeMonitorFileSource();
    const bundled: IBundledFile[] = disk
      .listFiles(directory)
      .map((path) => ({ path, text: Buffer.from(disk.readFile(path)).toString('utf8') }));
    const yamlSourceService = new YamlSourceService();
    const validatorSource = new AjvCompilingValidatorSource();
    const fromDisk = createCheckFileLoader(yamlSourceService, disk, validatorSource).load(
      directory,
    );
    const fromMemory = createCheckFileLoader(
      yamlSourceService,
      new InMemoryMonitorFileSource(bundled),
      validatorSource,
    ).load(directory);
    expect(JSON.stringify(fromMemory)).toBe(JSON.stringify(fromDisk));
    expect(fromMemory.checks.map((loaded) => loaded.file.name)).toEqual(['b', 'a']);
  });

  it('skips a dangling symbolic link when listing a directory on disk', () => {
    const directory = writeMonitorDirectory({ 'a.monitor.yml': check('a') });
    try {
      symlinkSync(join(directory, 'missing.monitor.yml'), join(directory, 'dangling.monitor.yml'));
    } catch {
      return; // creating a symbolic link is not permitted here (Windows without developer mode).
    }
    expect(new NodeMonitorFileSource().listFiles(directory)).toEqual([
      `${directory}/a.monitor.yml`,
    ]);
  });
});
