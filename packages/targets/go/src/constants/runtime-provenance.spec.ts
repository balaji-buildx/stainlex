import { fileURLToPath } from 'node:url';

import { beforeAll, describe, expect, it } from 'vitest';

import { buildClientCoreSdkContext } from '../../test/fixture-model.js';

import { GoRuntimeFilesService } from '../services/go-runtime-files.service.js';
import { GoSourceService } from '../services/go-source.service.js';
import { goRuntimeProvenance } from './go-runtime-provenance.constant.js';

const repositoryRoot = fileURLToPath(new URL('../../../../../', import.meta.url));

/** Every template slot, empty: the provenance is per file, whatever the slots hold. */
const emptySlots = new Map(
  ['client', 'config-fields', 'clone-fields', 'client-options'].map((name) => [name, '']),
);

/** One part of a citation: `<key> <path>[:<lines>]@<sha7>`, or the Go licence's own. */
const citationPartPattern = /^(?:[AHKO] [\w./]+(?::[\d,-]+)?@[0-9a-f]{7}|Go \d+\.\d+\.\d+ LICENSE)/;

describe('the Go runtime provenance manifest (review focus 5, M5 task 445)', () => {
  let shippedPaths: string[];

  beforeAll(async () => {
    const context = await buildClientCoreSdkContext(repositoryRoot);
    // The runtime layers' files, and the two common files `GoClientFileService` builds per SDK.
    shippedPaths = [
      ...new GoRuntimeFilesService(new GoSourceService())
        .listFiles(context, emptySlots)
        .map(({ path }) => path),
      'aliases.go',
      'internal/version.go',
    ].sort();
  });

  it('has an entry for every runtime file the writer ships, and none for a file it does not', () => {
    const entryPaths = goRuntimeProvenance.map(({ path }) => path).sort();

    expect(entryPaths).toEqual(shippedPaths);
  });

  it('has one entry per file', () => {
    const entryPaths = goRuntimeProvenance.map(({ path }) => path);

    expect(new Set(entryPaths).size).toBe(entryPaths.length);
  });

  it('cites each file by a reference path and pinned SHA, in every `;`-separated part', () => {
    const uncited = goRuntimeProvenance.filter(({ citation }) =>
      citation.split('; ').some((part) => !citationPartPattern.test(part)),
    );

    expect(uncited).toEqual([]);
  });

  // `aliases.go` and `internal/apierror/apierror.go` are common but written to v2's shape until
  // task 453, so they cite H and A, the v2 pair, instead.
  it('cites both H and O for every common file the two surfaces share', () => {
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
