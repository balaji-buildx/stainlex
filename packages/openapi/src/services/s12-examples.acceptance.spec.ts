import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { createConfigModule } from '@stainlex/config';
import { DiagnosticCollector, diagnosticCatalogue } from '@stainlex/diagnostics';
import { createSourcePositionsModule } from '@stainlex/source-positions';
import { afterAll, describe, expect, it } from 'vitest';

import { TransformCommand } from '../enums/transform-command.enum.js';
import type { IS12ExampleSource } from '../interfaces/i-s12-example-source.js';
import type { IS12FixtureRun } from '../interfaces/i-s12-fixture-run.js';
import { createOpenapiModule } from '../openapi.module.js';
import { NodeRemoteDocumentFetcher } from './node.remote-document-fetcher.js';

const { yamlSourceService } = createSourcePositionsModule();
const configModule = createConfigModule(yamlSourceService);
const { specLoaderService } = createOpenapiModule(
  yamlSourceService,
  new NodeRemoteDocumentFetcher(null),
);
const fixturesDirectory = fileURLToPath(
  new URL('../../../../test/fixtures/transforms/s12/', import.meta.url),
);
/** The sections a config must set so no default-applied note joins the transform findings. */
const configPreamble =
  'organization: { name: acme }\nenvironments: {}\nresources: {}\nreadme: {}\n';
const temporaryDirectory = mkdtempSync(join(tmpdir(), 'stainlex-s12-'));
const fixtureNames = readdirSync(fixturesDirectory, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)
  .sort();

afterAll(() => {
  rmSync(temporaryDirectory, { recursive: true, force: true });
});

/**
 * Reads one file of a fixture directory.
 *
 * @param name - the fixture directory.
 * @param file - the file inside it.
 * @returns the file's text.
 */
function readFixtureFile(name: string, file: string): string {
  return readFileSync(join(fixturesDirectory, name, file), 'utf8');
}

/**
 * Reads and checks a fixture's `source.json`.
 *
 * @param name - the fixture directory.
 * @returns the provenance and expected diagnostic codes.
 * @throws Error when the file does not have the documented shape.
 */
function readExampleSource(name: string): IS12ExampleSource {
  const parsed: unknown = JSON.parse(readFixtureFile(name, 'source.json'));
  if (!isExampleSource(parsed)) {
    throw new Error(`${name}/source.json is not a valid example source`);
  }
  return parsed;
}

/**
 * @param value - a parsed `source.json`.
 * @returns whether it has every field of {@link IS12ExampleSource}.
 */
function isExampleSource(value: unknown): value is IS12ExampleSource {
  return (
    typeof value === 'object' &&
    value !== null &&
    'archiveUrl' in value &&
    'retrieved' in value &&
    'section' in value &&
    'source' in value &&
    'expectedDiagnostics' in value &&
    Array.isArray(value.expectedDiagnostics)
  );
}

/**
 * Runs a fixture's transforms over its input.
 *
 * @param name - the fixture directory.
 * @returns the transformed document as plain data, and the codes of every finding in order.
 */
async function runFixture(name: string): Promise<IS12FixtureRun> {
  const configPath = join(temporaryDirectory, `${name}.stainless.yml`);
  writeFileSync(configPath, `${configPreamble}${readFixtureFile(name, 'transforms.yml')}`);
  const collector = new DiagnosticCollector(diagnosticCatalogue);
  const configDocument = configModule.configLoaderService.load(configPath, collector);
  const config = configModule.configValidationService.validate(configDocument, collector);
  const spec = await specLoaderService.load(
    {
      specPaths: [join(fixturesDirectory, name, 'input.yaml')],
      allowRemoteRefs: false,
      readPaths: [],
      transforms: config?.openapi?.transforms ?? [],
      configPositions: configDocument.positions,
    },
    collector,
  );
  return {
    data: spec?.bundledDocument ?? null,
    codes: collector.list().map((diagnostic) => diagnostic.code),
  };
}

describe('Stainless transforms reference examples (F5 acceptance 5)', () => {
  it('f5-acceptance-5: the fixtures exercise all six commands', () => {
    const used = fixtureNames.flatMap((name) =>
      [...readFixtureFile(name, 'transforms.yml').matchAll(/command:\s*(\w+)/gu)].map(
        (match) => match[1],
      ),
    );

    expect(fixtureNames.length).toBeGreaterThan(0);
    for (const command of Object.values(TransformCommand)) {
      expect(used).toContain(command);
    }
  });

  it.each(fixtureNames)('f5-acceptance-5: %s produces the documented result', async (name) => {
    const source = readExampleSource(name);
    const expected = yamlSourceService.parse(
      'expected.yaml',
      readFileSync(join(fixturesDirectory, name, 'expected.yaml')),
    ).data;

    const { data, codes } = await runFixture(name);

    expect(data).toEqual(expected);
    expect(codes).toEqual(source.expectedDiagnostics);
  });
});
