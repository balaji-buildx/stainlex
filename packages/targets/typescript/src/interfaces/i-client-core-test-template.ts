import type { ISdkModel } from '@stainlex/sdk-model';

import type { ClientCoreTestSlot } from '../enums/client-core-test-slot.enum.js';

/**
 * One client-core test template under `runtime/tests/`, and the slots it marks.
 */
export interface IClientCoreTestTemplate {
  /** The test's path inside the SDK's `tests/`, which is also the template's inside `runtime/tests/`. */
  path: string;
  /**
   * The template's path inside `runtime/tests/` when it is not `path`: a variant of a test, written
   * at `path` in place of the usual one, such as the qs encoder's `stringifyQuery-qs.test.ts`.
   */
  sourcePath?: string;
  /** The slots the template marks: each exactly once, and no other. */
  slots: readonly ClientCoreTestSlot[];
  /**
   * Whether the SDK gets this test: absent for a test every SDK gets. A test of something an SDK may
   * lack, such as pages or an idempotency header, is written only for an SDK that has it.
   */
  isWrittenFor?: (model: ISdkModel) => boolean;
}
