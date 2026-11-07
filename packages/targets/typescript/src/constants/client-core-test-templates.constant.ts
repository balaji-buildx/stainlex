import { ClientCoreTestSlot } from '../enums/client-core-test-slot.enum.js';
import type { IClientCoreTestTemplate } from '../interfaces/i-client-core-test-template.js';

/**
 * The client-core test templates every SDK ships under `tests/`, named as the reference SDK names its
 * own (`index.test.ts`, `buildHeaders.test.ts`), in path order so the output never depends on the
 * file system (P3). A template gains its file here, with the slots it marks.
 */
export const clientCoreTestTemplates: readonly IClientCoreTestTemplate[] = [
  { path: 'buildHeaders.test.ts', slots: [] },
  {
    path: 'index.test.ts',
    slots: [
      ClientCoreTestSlot.testClientImport,
      ClientCoreTestSlot.testClientOptions,
      ClientCoreTestSlot.testEnvironmentVariables,
    ],
  },
];
