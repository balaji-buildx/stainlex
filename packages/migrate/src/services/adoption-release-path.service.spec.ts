import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { DiagnosticCollector, diagnosticCatalogue } from '@stainlex/diagnostics';
import {
  ExtraFilesUpdaterService,
  ImplicitVersionFilesService,
  ReleaseConfigService,
  ReleaseJsonService,
  ReleaseManifestService,
} from '@stainlex/release';
import { GitRepositoryService } from '@stainlex/repo';
import { YamlSourceService } from '@stainlex/source-positions';
import { afterAll, describe, expect, it } from 'vitest';

import { AdoptionLayoutVariant } from '../enums/adoption-layout-variant.enum.js';
import type { IAdoptionLayout } from '../interfaces/i-adoption-layout.js';
import { AdoptionReleasePathService } from './adoption-release-path.service.js';
import { gitExecutable, SpawnProcessRunner } from './git-process-runner.spec-support.js';

const scratchDirectory = mkdtempSync(join(tmpdir(), 'stainlex-adoption-release-path-'));
const json = new ReleaseJsonService();
const yamlSourceService = new YamlSourceService();
const service = new AdoptionReleasePathService({
  gitRepositoryService: new GitRepositoryService(new SpawnProcessRunner(), gitExecutable),
  releaseManifestService: new ReleaseManifestService(json),
  releaseConfigService: new ReleaseConfigService(json, yamlSourceService),
  extraFilesUpdaterService: new ExtraFilesUpdaterService(json, yamlSourceService),
  implicitVersionFilesService: new ImplicitVersionFilesService(
    json,
    new ExtraFilesUpdaterService(json, yamlSourceService),
  ),
  createCollector: (): DiagnosticCollector => new DiagnosticCollector(diagnosticCatalogue),
});

/** G0 on `generated`, N0 on `next`; only the two refs are read. */
const layout: IAdoptionLayout = {
  variant: AdoptionLayoutVariant.plain,
  generatedRef: 'generated',
  integratedRef: 'next',
  integratedBranch: 'next',
  stats: null,
  hasReleasePleaseConfig: true,
  hasReleasePleaseManifest: true,
  releaseBranches: [],
  workingBranches: [],
  scripts: [],
  workflows: [],
  hasStlcWorkspace: false,
  stlcCrossCheckLine: null,
};

/** The manifest N0 releases from. */
const manifestText = '{\n  ".": "1.3.0"\n}\n';

/** Runs git in a repository, as `SpawnProcessRunner` does: an empty environment. */
function git(repositoryPath: string, ...gitArguments: string[]): void {
  const child = spawnSync(gitExecutable, gitArguments, {
    cwd: repositoryPath,
    env: {},
    encoding: 'utf8',
  });
  if (child.status !== 0) {
    throw new Error(`git ${gitArguments.join(' ')} failed: ${child.stderr}`);
  }
}

/** Writes files under a directory, creating their directories. */
function writeFiles(directory: string, files: Readonly<Record<string, string>>): void {
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(directory, path)), { recursive: true });
    writeFileSync(join(directory, path), content);
  }
}

/**
 * Builds a scratch clone whose `next` holds N0's config and manifest at 1.3.0, and whose working
 * tree (T1) holds `files`, as G0 left them at 1.2.0.
 *
 * @param name - the clone's directory name.
 * @param releaseType - N0's `release-type`.
 * @param files - T1's files, tracked at G0.
 * @param untrackedFiles - files T1 holds that G0 does not track.
 * @returns the clone's path.
 */
function createClone(
  name: string,
  releaseType: string,
  files: Record<string, string>,
  untrackedFiles: Record<string, string> = {},
): string {
  const repositoryPath = join(scratchDirectory, name);
  mkdirSync(repositoryPath);
  git(repositoryPath, 'init', '--quiet', '--initial-branch=generated');
  git(repositoryPath, 'config', 'user.name', 'tester');
  git(repositoryPath, 'config', 'user.email', 'tester@example.invalid');
  writeFiles(repositoryPath, { 'README.md': 'g0\n', ...files });
  git(repositoryPath, 'add', '--all');
  git(repositoryPath, 'commit', '--quiet', '-m', 'g0');
  git(repositoryPath, 'branch', 'next');
  git(repositoryPath, 'checkout', '--quiet', 'next');
  writeFiles(repositoryPath, {
    'release-please-config.json': `${JSON.stringify({
      packages: { '.': {} },
      $schema: 'https://example.invalid/schema.json',
      'include-v-in-tag': true,
      'include-component-in-tag': false,
      versioning: 'prerelease',
      prerelease: true,
      'bump-minor-pre-major': true,
      'bump-patch-for-minor-pre-major': false,
      'pull-request-header': 'Automated Release PR',
      'pull-request-title-pattern': `release: \${version}`,
      'changelog-sections': [{ type: 'feat', section: 'Features' }],
      'release-type': releaseType,
      'extra-files': [],
    })}\n`,
    '.release-please-manifest.json': manifestText,
  });
  git(repositoryPath, 'add', '--all');
  git(repositoryPath, 'commit', '--quiet', '-m', 'n0');
  git(repositoryPath, 'checkout', '--quiet', 'generated');
  writeFiles(repositoryPath, untrackedFiles);
  return repositoryPath;
}

/** Writes the manifest version into T1 of a clone. */
async function writeVersion(repositoryPath: string): Promise<string | null> {
  return service.writeManifestVersion({
    repositoryPath,
    layout,
    collector: new DiagnosticCollector(diagnosticCatalogue),
  });
}

/** Reads a file of a clone's working tree. */
function read(repositoryPath: string, path: string): string {
  return readFileSync(join(repositoryPath, path), 'utf8');
}

afterAll(() => {
  rmSync(scratchDirectory, { recursive: true, force: true });
});

describe('AdoptionReleasePathService bumps the implicit version files a release does (597-S)', () => {
  it('bumps a python SDK: pyproject.toml, setup.cfg, setup.py, the package __init__.py and every version.py', async () => {
    const repositoryPath = createClone('python', 'python', {
      'pyproject.toml': '[project]\nname = "acme-sdk"\nversion = "1.2.0"\n',
      'setup.cfg': '[metadata]\nversion = 1.2.0\n',
      'setup.py': "setup(name='acme', version='1.2.0')\n",
      'src/acme_sdk/__init__.py': '__version__ = "1.2.0"  # x\n',
      'src/acme_sdk/_internal/version.py': "__version__ = '1.2.0'\n",
      'version.py': '__version__ = "1.2.0"\n',
    });

    await expect(writeVersion(repositoryPath)).resolves.toBe('1.3.0');

    expect(read(repositoryPath, 'pyproject.toml')).toBe(
      '[project]\nname = "acme-sdk"\nversion = "1.3.0"\n',
    );
    expect(read(repositoryPath, 'setup.cfg')).toBe('[metadata]\nversion = 1.3.0\n');
    expect(read(repositoryPath, 'setup.py')).toBe("setup(name='acme', version='1.3.0')\n");
    expect(read(repositoryPath, 'src/acme_sdk/__init__.py')).toBe('__version__ = "1.3.0"  # x\n');
    expect(read(repositoryPath, 'src/acme_sdk/_internal/version.py')).toBe(
      "__version__ = '1.3.0'\n",
    );
    expect(read(repositoryPath, 'version.py')).toBe('__version__ = "1.3.0"\n');
  });

  it('bumps a node SDK: package.json, the lock file and samples/package.json', async () => {
    const repositoryPath = createClone('node', 'node', {
      'package.json': '{\n  "name": "acme",\n  "version": "1.2.0"\n}\n',
      'package-lock.json':
        '{\n  "name": "acme",\n  "version": "1.2.0",\n  "lockfileVersion": 3,\n  "packages": {\n    "": {\n      "version": "1.2.0"\n    }\n  }\n}\n',
      'samples/package.json': '{\n  "dependencies": {\n    "acme": "^1.2.0"\n  }\n}\n',
    });

    await writeVersion(repositoryPath);

    expect(JSON.parse(read(repositoryPath, 'package.json'))).toEqual({
      name: 'acme',
      version: '1.3.0',
    });
    expect(read(repositoryPath, 'package-lock.json')).toContain('"version": "1.3.0"');
    expect(read(repositoryPath, 'package-lock.json')).not.toContain('1.2.0');
    expect(read(repositoryPath, 'samples/package.json')).toContain('"acme": "^1.3.0"');
  });

  it('leaves a version.py that G0 does not track alone, as a release lists tracked files only', async () => {
    const repositoryPath = createClone(
      'untracked',
      'python',
      { 'version.py': '__version__ = "1.2.0"\n' },
      { '.venv/lib/version.py': '__version__ = "1.2.0"\n' },
    );

    await writeVersion(repositoryPath);

    expect(read(repositoryPath, 'version.py')).toBe('__version__ = "1.3.0"\n');
    expect(read(repositoryPath, '.venv/lib/version.py')).toBe('__version__ = "1.2.0"\n');
  });

  it('writes nothing for a go SDK', async () => {
    const repositoryPath = createClone('go', 'go', { 'version.py': '__version__ = "1.2.0"\n' });

    await writeVersion(repositoryPath);

    expect(read(repositoryPath, 'version.py')).toBe('__version__ = "1.2.0"\n');
  });
});
