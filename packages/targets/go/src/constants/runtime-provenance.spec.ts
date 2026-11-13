import type { ISdkModel } from '@stainlex/sdk-model';
import { describe, expect, it } from 'vitest';

import type { IGoSdkContext } from '../interfaces/i-go-sdk-context.js';
import { GoRuntimeFilesService } from '../services/go-runtime-files.service.js';
import { GoSourceService } from '../services/go-source.service.js';
import { goRuntimeProvenance } from './go-runtime-provenance.constant.js';

/** An SDK to list the runtime for: only the fields `listFiles` reads. */
const context: IGoSdkContext = {
  model: { client: { className: 'Acme' } } as ISdkModel,
  modulePath: 'example.invalid/acme-go',
  packageName: 'acme',
  goVersion: '1.22',
  header: '// header\n\n',
};

/** Every template slot, empty: the provenance is per file, whatever the slots hold. */
const emptySlots = new Map(
  ['client', 'config-fields', 'clone-fields', 'client-options'].map((name) => [name, '']),
);

/** A citation: `<key> <path>[:<lines>]@<sha7>`, `;`-separated, or the Go licence's own. */
const citationPattern = /^(?:[AHKO] [\w./]+(?::[\d,-]+)?@[0-9a-f]{7}|Go \d+\.\d+\.\d+ LICENSE)/;

describe('the Go runtime provenance manifest (review focus 5, M5 task 445)', () => {
  // The runtime layers' files, and the two common files `GoClientFileService` builds per SDK.
  const shippedPaths = [
    ...new GoRuntimeFilesService(new GoSourceService())
      .listFiles(context, emptySlots)
      .map(({ path }) => path),
    'aliases.go',
    'internal/version.go',
  ].sort();

  it('has an entry for every runtime file the writer ships, and none for a file it does not', () => {
    const entryPaths = goRuntimeProvenance.map(({ path }) => path).sort();

    expect(entryPaths).toEqual(shippedPaths);
  });

  it('has one entry per file', () => {
    const entryPaths = goRuntimeProvenance.map(({ path }) => path);

    expect(new Set(entryPaths).size).toBe(entryPaths.length);
  });

  it('cites each file by a reference path and pinned SHA', () => {
    const uncited = goRuntimeProvenance.filter(({ citation }) => !citationPattern.test(citation));

    expect(uncited).toEqual([]);
  });

  it('cites both H and O for every common file, the vintage pair the common layer is written to', () => {
    const commonPaths = [
      'default_http_client.go',
      'internal/apiform/form.go',
      'internal/requestconfig/requestconfig.go',
      'internal/version.go',
      'internal/testutil/testutil.go',
      'option/middleware.go',
      'option/requestoption.go',
    ];
    const common = goRuntimeProvenance.filter(({ path }) => commonPaths.includes(path));

    expect(common.map(({ path }) => path)).toEqual(commonPaths);
    expect(
      common.filter(
        ({ citation }) => !citation.includes('@8dd4897') || !citation.includes('@f279718'),
      ),
    ).toEqual([]);
  });
});
