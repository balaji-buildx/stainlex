import { SpecPointerService } from '@stainlex/openapi';
import { ModelNamingService } from '@stainlex/sdk-model';
import { describe, expect, it } from 'vitest';

import { createTypeScriptWriter } from '../../../targets/typescript/src/test-support/sdk-pipeline.spec-support.js';
import { createArtefactsModule } from '../artefacts.module.js';
import { loadAcmeFixture } from './acme-fixture.spec-support.js';
import { ReadmeBlockUnitService } from './readme-block-unit.service.js';

const { model } = await loadAcmeFixture();
const typeScriptWriter = createTypeScriptWriter(new ModelNamingService());
const readmeBlockUnitService = new ReadmeBlockUnitService();
const { readmeFileService } = createArtefactsModule(
  typeScriptWriter.languageProfile,
  new SpecPointerService(),
);

/** A README with a shell block, a self-contained block and a snippet that assumes `client`. */
const readme = [
  '# Acme TypeScript API Library', // 1
  '', // 2
  '## Installation', // 3
  '```sh', // 4
  'npm install acme', // 5
  '```', // 6
  '## Usage', // 7
  '```ts', // 8
  "import Acme from 'acme';", // 9
  '', // 10
  'const client = new Acme();', // 11
  '```', // 12
  '### Retries', // 13
  'Prose.', // 14
  '```ts', // 15
  "await client.accounts.retrieve('a1');", // 16
  '```', // 17
  '',
].join('\n');

describe('ReadmeBlockUnitService (F34, Gate TS-6, OD-61)', () => {
  it('extracts every TypeScript block in order, with its heading and first README line, skipping sh blocks', () => {
    expect(readmeBlockUnitService.extractBlocks(readme)).toEqual([
      {
        index: 1,
        heading: 'Usage',
        startLine: 9,
        lines: ["import Acme from 'acme';", '', 'const client = new Acme();'],
      },
      {
        index: 2,
        heading: 'Retries',
        startLine: 16,
        lines: ["await client.accounts.retrieve('a1');"],
      },
    ]);
  });

  it('writes one readme/<n>.ts unit per block: a self-contained block gets only export {}', () => {
    const [usage] = readmeBlockUnitService.buildUnits(model, readme, 'typescript');

    expect(usage?.file).toEqual({
      path: 'readme/1.ts',
      content: "import Acme from 'acme';\n\nconst client = new Acme();\nexport {};\n",
    });
    expect(usage?.preambleLineCount).toBe(0);
  });

  it('prepends the package import and declare const client to a snippet that assumes them (OD-61 preamble)', () => {
    const [, retries] = readmeBlockUnitService.buildUnits(model, readme, 'typescript');

    expect(retries?.file).toEqual({
      path: 'readme/2.ts',
      content: [
        "import Acme from 'acme';",
        'declare const client: Acme;',
        "await client.accounts.retrieve('a1');",
        'export {};',
        '',
      ].join('\n'),
    });
    expect(retries?.preambleLineCount).toBe(2);
    expect(retries?.block.heading).toBe('Retries');
  });

  it('still imports the client class into a block that imports only a helper from the package', () => {
    const helperOnly = ['## Uploads', '```ts', "import { toFile } from 'acme';", '```', ''].join(
      '\n',
    );

    expect(
      readmeBlockUnitService.buildUnits(model, helperOnly, 'typescript')[0]?.file.content,
    ).toBe(
      [
        "import Acme from 'acme';",
        'declare const client: Acme;',
        "import { toFile } from 'acme';",
        'export {};',
        '',
      ].join('\n'),
    );
  });

  it('takes a default import beside named ones as the client class imported', () => {
    const withHelper = [
      '## Uploads',
      '```ts',
      "import Acme, { toFile } from 'acme';",
      'const client = new Acme();',
      '```',
      '',
    ].join('\n');

    expect(
      readmeBlockUnitService.buildUnits(model, withHelper, 'typescript')[0]?.preambleLineCount,
    ).toBe(0);
  });

  it("covers every TypeScript block of the acme SDK's own README", () => {
    const { content } = readmeFileService.build(model);
    const fenceCount = content.split('\n').filter((line) => line === '```ts').length;

    expect(readmeBlockUnitService.buildUnits(model, content, 'typescript')).toHaveLength(
      fenceCount,
    );
  });
});
