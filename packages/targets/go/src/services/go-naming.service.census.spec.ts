import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { createConfigModule } from '@stainlex/config';
import { createOpenapiModule, NodeRemoteDocumentFetcher } from '@stainlex/openapi';
import { createSdkModelModule, defaultInitialisms } from '@stainlex/sdk-model';
import { createSourcePositionsModule } from '@stainlex/source-positions';
import { ModelRenameService } from '@stainlex/writer-kit';
import { describe, expect, it } from 'vitest';

import { GoSurface } from '../enums/go-surface.enum.js';
import type { IGoNamingContext } from '../interfaces/i-go-naming-context.js';
import { GoNamingService } from './go-naming.service.js';

/** One enum constant pinned in the cache: its type, value, written name and `<A|H>:<file>:<line>`. */
type ICensusRow = [type: string, value: string, name: string, cite: string];

const { yamlSourceService } = createSourcePositionsModule();
const { modelNamingService } = createSdkModelModule(
  createOpenapiModule(yamlSourceService, new NodeRemoteDocumentFetcher(null)),
  createConfigModule(yamlSourceService),
);
const goNamingService = new GoNamingService(modelNamingService, new ModelRenameService());
const v2Context: IGoNamingContext = {
  casing: { initialisms: defaultInitialisms, overrides: [] },
  surface: GoSurface.v2,
};

/**
 * Every enum constant of anthropic-sdk-go 1.31.0 (A, @80df704) and hypeman-go 0.21.0 (H, @8dd4897) in
 * `test/reference/.cache`, taken from its `const ( ... )` blocks: 384 rows.
 */
const censusRows = JSON.parse(
  readFileSync(
    fileURLToPath(new URL('../../test/go-enum-constant-census.json', import.meta.url)),
    'utf8',
  ),
) as ICensusRow[];

/** The digit-leading values (`5m`, `1h`), which v2 writes with the property name inserted and stainlex refuses. */
const refusedRows = censusRows.filter(([, value]) => /^[0-9]/.test(value));

describe('GoNamingService.toEnumConstantName over A and H enum constants (task 450-N)', () => {
  it('pins 384 constants, 4 of them digit-leading', () => {
    expect(censusRows).toHaveLength(384);
    expect(refusedRows.map(([, , , cite]) => cite)).toEqual([
      'A:betamessage.go:551',
      'A:betamessage.go:552',
      'A:message.go:512',
      'A:message.go:513',
    ]);
  });

  it.each(censusRows.filter((row) => !refusedRows.includes(row)))(
    '%s %j is written as %s (%s)',
    (type, value, name) => {
      expect(goNamingService.toEnumConstantName(type, value, v2Context)).toBe(name);
    },
  );

  it('refuses the digit-leading values, whose v2 form (`CacheControlEphemeralTTLTTL5m`) is UNCONFIRMED', () => {
    for (const [type, value] of refusedRows) {
      expect(goNamingService.toEnumConstantName(type, value, v2Context)).toBeNull();
    }
  });
});
