import {
  DiagnosticCollector,
  diagnosticCatalogue,
  DiagnosticSeverity,
} from '@stainlex/diagnostics';
import { YamlSourceService } from '@stainlex/source-positions';
import { beforeEach, describe, expect, it } from 'vitest';

import { ReleaseFileInvalidException } from '../exceptions/release-file-invalid.exception.js';
import { ReleaseConfigService } from './release-config.service.js';
import { ReleaseJsonService } from './release-json.service.js';
import {
  buildReferenceConfigText,
  hashText,
  isaacusTypescriptReleaseFiles,
  knockGoReleaseFiles,
  readPinnedHash,
  referenceReleaseFiles,
} from './release-reference.spec-support.js';

const file = 'release-please-config.json';

/** A parsed config the tests edit before it is read. */
type IEditableConfig = Record<string, object | string | boolean | undefined>;

/** One refused value: what is changed in a valid config, and the field the finding names. */
interface IRefusal {
  readonly name: string;
  readonly change: Partial<IEditableConfig>;
  readonly field: string;
}

const refusals: readonly IRefusal[] = [
  { name: 'a second package', change: { packages: { '.': {}, sub: {} } }, field: 'packages' },
  { name: 'package settings', change: { packages: { '.': { a: 1 } } }, field: 'packages' },
  { name: 'versioning default', change: { versioning: 'default' }, field: 'versioning' },
  { name: 'an unobserved release type', change: { 'release-type': 'java' }, field: 'release-type' },
  { name: 'prerelease-type', change: { 'prerelease-type': 'beta' }, field: 'prerelease-type' },
  {
    name: 'a section key',
    change: { 'changelog-sections': [{ type: 'feat', section: 'F', extra: 1 }] },
    field: 'changelog-sections[0].extra',
  },
  {
    name: 'a structured string entry',
    change: { 'extra-files': ['package.json'] },
    field: 'extra-files[0]',
  },
  {
    name: 'an unobserved object type',
    change: { 'extra-files': [{ type: 'yaml', path: 'a.yaml', jsonpath: '$.version' }] },
    field: 'extra-files[0].type',
  },
  {
    name: 'a toml jsonpath other than the project version',
    change: { 'extra-files': [{ type: 'toml', path: 'a.toml', jsonpath: '$.version' }] },
    field: 'extra-files[0].jsonpath',
  },
  {
    name: 'an unobserved jsonpath',
    change: { 'extra-files': [{ type: 'json', path: 'a.json', jsonpath: '$.a.b' }] },
    field: 'extra-files[0].jsonpath',
  },
  {
    name: 'a glob',
    change: { 'extra-files': [{ type: 'json', path: 'a', jsonpath: '$.version', glob: true }] },
    field: 'extra-files[0].glob',
  },
];

describe('ReleaseConfigService', () => {
  const service = new ReleaseConfigService(new ReleaseJsonService(), new YamlSourceService());
  let collector: DiagnosticCollector;

  /** The knock-go config with `change` merged over its parsed form. */
  const changedKnockConfig = (change: Partial<IEditableConfig>): string => {
    const config = JSON.parse(buildReferenceConfigText(knockGoReleaseFiles)) as IEditableConfig;
    return JSON.stringify({ ...config, ...change }, null, 2);
  };

  beforeEach(() => {
    collector = new DiagnosticCollector(diagnosticCatalogue);
  });

  describe.each(referenceReleaseFiles)('the real config of $fixture', (files) => {
    const text = buildReferenceConfigText(files);

    it('is the pinned file, byte for byte', () => {
      expect(hashText(text)).toBe(readPinnedHash(files.fixture, 'release-please-config.json'));
    });

    it('reads with no diagnostic and writes back byte-identical', () => {
      const config = service.read(text, file, collector);

      expect(collector.list()).toEqual([]);
      expect(service.write(config)).toBe(text);
    });
  });

  it('reads the observed values', () => {
    const config = service.read(buildReferenceConfigText(knockGoReleaseFiles), file, collector);

    expect(config).toMatchObject({
      includeVInTag: true,
      includeComponentInTag: false,
      versioning: 'prerelease',
      prerelease: true,
      bumpMinorPreMajor: true,
      bumpPatchForMinorPreMajor: false,
      pullRequestHeader: 'Automated Release PR',
      releaseType: 'go',
      extraFiles: ['internal/version.go', 'README.md'],
      format: { indent: '  ', trailingNewline: false },
    });
    expect(config.pullRequestTitlePattern).toMatch(/^release: /);
    expect(config.changelogSections).toHaveLength(11);
    expect(
      config.changelogSections.filter((section) => section.hidden).map((section) => section.type),
    ).toEqual(['test', 'ci']);
  });

  it('accepts bump-patch-for-minor-pre-major true and writes it back', () => {
    const text = changedKnockConfig({ 'bump-patch-for-minor-pre-major': true });
    const config = service.read(text, file, collector);

    expect(collector.list()).toEqual([]);
    expect(config.bumpPatchForMinorPreMajor).toBe(true);
    expect(service.write(config)).toBe(text);
  });

  it('reads the json extra-files object', () => {
    const config = service.read(
      buildReferenceConfigText(isaacusTypescriptReleaseFiles),
      file,
      collector,
    );

    expect(config.extraFiles.at(-1)).toEqual({
      type: 'json',
      path: 'packages/mcp-server/package.json',
      jsonpath: '$.version',
    });
  });

  it("reads and writes the toml extra-files object for pyproject.toml's project version", () => {
    const text = changedKnockConfig({
      'extra-files': [{ type: 'toml', path: 'pyproject.toml', jsonpath: '$.project.version' }],
    });

    const config = service.read(text, file, collector);

    expect(collector.list()).toEqual([]);
    expect(config.extraFiles).toEqual([
      { type: 'toml', path: 'pyproject.toml', jsonpath: '$.project.version' },
    ]);
    expect(service.write(config)).toBe(text);
  });

  it('raises Release/UnsupportedOption (Error), naming the field, for an extra field', () => {
    service.read(changedKnockConfig({ reviewers: ['someone'] }), file, collector);

    const diagnostics = collector.list();
    expect(diagnostics).toHaveLength(1);
    expect(diagnostics[0]).toMatchObject({
      code: 'Release/UnsupportedOption',
      severity: DiagnosticSeverity.error,
    });
    expect(diagnostics[0]?.message).toContain("'reviewers'");
    expect(diagnostics[0]?.location.config).toMatchObject({ file, keyPath: 'reviewers' });
  });

  it.each(refusals)('refuses $name', ({ change, field }) => {
    service.read(changedKnockConfig(change), file, collector);

    expect(collector.list().map((diagnostic) => diagnostic.message.split("'")[1])).toEqual([field]);
  });

  it('locates a nested refusal at its key, one-based', () => {
    const edited = changedKnockConfig({
      'extra-files': [{ type: 'yaml', path: 'a', jsonpath: '$.version' }],
    });
    const lines = edited.split('\n');
    const index = lines.findIndex((candidate) => candidate.includes('"yaml"'));
    service.read(edited, file, collector);

    expect(collector.list()[0]?.location.config).toEqual({
      file,
      line: index + 1,
      column: (lines[index] ?? '').indexOf('"type"') + 1,
      keyPath: 'extra-files[0].type',
    });
  });

  it('leaves a refused entry out, so a write never carries it on', () => {
    const config = service.read(
      changedKnockConfig({ 'extra-files': ['README.md', 'package.json'] }),
      file,
      collector,
    );

    expect(config.extraFiles).toEqual(['README.md']);
  });

  it.each([
    ['../escape/src/version.ts'],
    ['src/../../version.ts'],
    ['/etc/version.ts'],
    ['C:/version.ts'],
    ['..\\version.ts'],
  ])('throws naming the entry for an extra-files path that leaves the repository: %s', (entry) => {
    expect(() =>
      service.read(changedKnockConfig({ 'extra-files': ['README.md', entry] }), file, collector),
    ).toThrow(`'extra-files[1]' (${entry}) leaves the repository`);
    expect(() =>
      service.read(
        changedKnockConfig({
          'extra-files': [{ type: 'json', path: entry, jsonpath: '$.version' }],
        }),
        file,
        collector,
      ),
    ).toThrow(ReleaseFileInvalidException);
  });

  it.each([['.git/config'], ['.GIT/hooks/pre-commit'], ['.'], ['a/..'], ['..foo/../.git/HEAD']])(
    "throws naming the entry for an extra-files path that is not a file of the repository's tree: %s",
    (entry) => {
      expect(() =>
        service.read(changedKnockConfig({ 'extra-files': [entry] }), file, collector),
      ).toThrow(`'extra-files[0]' (${entry}) is not a file of the repository's tree`);
    },
  );

  it('accepts an extra-files path whose first segment only begins with two dots', () => {
    const config = service.read(
      changedKnockConfig({ 'extra-files': ['..foo/version.go'] }),
      file,
      collector,
    );

    expect(config.extraFiles).toEqual(['..foo/version.go']);
  });

  it('throws when the text is not a JSON object or a required field is missing', () => {
    expect(() => service.read('[]', file, collector)).toThrow(ReleaseFileInvalidException);
    expect(() => service.read('{', file, collector)).toThrow(ReleaseFileInvalidException);
    expect(() =>
      service.read(changedKnockConfig({ 'pull-request-header': undefined }), file, collector),
    ).toThrow("'pull-request-header' is missing or not a string");
  });
});
