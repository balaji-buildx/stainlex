import { createConfigModule } from '@stainlex/config';
import { createOpenapiModule, NodeRemoteDocumentFetcher } from '@stainlex/openapi';
import { createSdkModelModule } from '@stainlex/sdk-model';
import { createSourcePositionsModule } from '@stainlex/source-positions';
import { ArtefactKind } from '@stainlex/writer-kit';
import { describe, expect, it } from 'vitest';

import { createGoModule } from '../go.module.js';

const { yamlSourceService } = createSourcePositionsModule();
const { modelNamingService } = createSdkModelModule(
  createOpenapiModule(yamlSourceService, new NodeRemoteDocumentFetcher(null)),
  createConfigModule(yamlSourceService),
);
const { languageProfile } = createGoModule(modelNamingService).goWriter;

describe('GoLanguageProfile (M4 task 326)', () => {
  it('takes an option name the runtime RequestConfig or option package already has', () => {
    expect(languageProfile.isClientOptionNameFree('max_retries', [])).toBe(false);
    expect(languageProfile.isClientOptionNameFree('http_client', [])).toBe(false);
    expect(languageProfile.isClientOptionNameFree('debug_log', [])).toBe(false);
    expect(languageProfile.isClientOptionNameFree('execute', [])).toBe(false);
    expect(languageProfile.isClientOptionNameFree('clone', [])).toBe(false);
  });

  it('leaves any other option name free, whatever the schemes, since no scheme helper is written', () => {
    expect(languageProfile.isClientOptionNameFree('region', ['BearerAuth'])).toBe(true);
    expect(languageProfile.isClientOptionNameFree('api_key', [])).toBe(true);
  });

  it('is given only the language-independent artefacts, owned by F23 (M5)', () => {
    expect(languageProfile.artefactSupport).toEqual({
      writtenArtefacts: [ArtefactKind.license, ArtefactKind.stats],
      owner: 'F23 (M5)',
    });
  });
});
