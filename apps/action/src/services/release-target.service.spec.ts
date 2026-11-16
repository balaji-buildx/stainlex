import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { createConfigModule } from '@stainlex/config';
import { DiagnosticCollector, diagnosticCatalogue } from '@stainlex/diagnostics';
import { YamlSourceService } from '@stainlex/source-positions';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { ReleaseModeRefusedException } from '../exceptions/release-mode-refused.exception.js';
import { ReleaseTargetService } from './release-target.service.js';

const service = new ReleaseTargetService(createConfigModule(new YamlSourceService()));

describe('ReleaseTargetService', () => {
  let root = '';
  let collector: DiagnosticCollector;

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'stainlex-release-target-'));
    collector = new DiagnosticCollector(diagnosticCatalogue);
  });

  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  });

  function writeConfig(targets: string, codeflow = ''): string {
    const path = join(root, 'stainless.yml');
    writeFileSync(path, `organization:\n  name: acme\n${codeflow}targets:\n${targets}`);
    return path;
  }

  it('resolves the target whose production_repo names the repository, with every release key', () => {
    const path = writeConfig(
      [
        '  python:',
        '    production_repo: acme/acme-python',
        '  typescript:',
        '    package_name: acme',
        '    production_repo: Acme/Acme-Node#stable',
        '    publish:',
        '      release:',
        '        prerelease: true',
        '      github:',
        '        release_assets:',
        '          - dist/cli.tar.gz',
        '          - name: notes.txt',
        '            path: docs/NOTES.md',
        '',
      ].join('\n'),
      'codeflow:\n  reviewers: [alice, bob]\n',
    );

    expect(service.resolveTarget(path, 'acme/acme-node', collector)).toEqual({
      name: 'typescript',
      releaseBranch: 'stable',
      prerelease: true,
      assets: [
        { name: 'cli.tar.gz', path: 'dist/cli.tar.gz' },
        { name: 'notes.txt', path: 'docs/NOTES.md' },
      ],
      reviewers: ['alice', 'bob'],
    });
  });

  it('prefers publish.release.branch, and falls back to main with no prerelease, assets or reviewers', () => {
    const named = writeConfig(
      '  go:\n    production_repo: acme/acme-go#dev\n    publish:\n      release:\n        branch: release\n',
    );
    expect(service.resolveTarget(named, 'acme/acme-go', collector).releaseBranch).toBe('release');

    const bare = writeConfig('  go:\n    production_repo: acme/acme-go\n');
    expect(service.resolveTarget(bare, 'acme/acme-go', collector)).toMatchObject({
      releaseBranch: 'main',
      prerelease: false,
      assets: [],
      reviewers: [],
    });
  });

  it.each([
    ['no target names the repository', '  go:\n    production_repo: acme/other\n'],
    [
      'two targets name the repository',
      '  go:\n    production_repo: acme/sdk\n  python:\n    production_repo: acme/sdk\n',
    ],
  ])('refuses when %s', (_case, targets) => {
    const path = writeConfig(targets);

    expect(() => service.resolveTarget(path, 'acme/sdk', collector)).toThrow(
      ReleaseModeRefusedException,
    );
  });

  it('reports the located Fatal of a malformed config in the run collector', () => {
    const path = join(root, 'stainless.yml');
    writeFileSync(path, 'organization:\n  name: [acme\n');

    expect(() => service.resolveTarget(path, 'acme/sdk', collector)).toThrow();
    const [fatal] = collector.list();
    expect(collector.list()).toHaveLength(1);
    expect(fatal).toMatchObject({ severity: 'fatal', code: 'UserGeneratedFatalError' });
    expect(fatal?.location.config).toMatchObject({
      file: path,
      line: expect.any(Number) as number,
    });
  });

  it('reads each asset, and refuses a path outside the repository or a missing file', async () => {
    mkdirSync(join(root, 'dist'));
    writeFileSync(join(root, 'dist', 'cli.tar.gz'), 'archive');

    const [asset] = await service.readAssets(root, [{ name: 'cli', path: 'dist/cli.tar.gz' }]);
    expect(asset?.name).toBe('cli');
    expect(Buffer.from(asset?.bytes ?? []).toString()).toBe('archive');

    await expect(service.readAssets(root, [{ name: 'x', path: '../x' }])).rejects.toBeInstanceOf(
      ReleaseModeRefusedException,
    );
    await expect(
      service.readAssets(root, [{ name: 'x', path: 'dist/missing' }]),
    ).rejects.toBeInstanceOf(ReleaseModeRefusedException);
  });
});
