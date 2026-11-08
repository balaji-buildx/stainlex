import type { ISdkModel } from '@stainlex/sdk-model';

import type { ClientCoreTestSlot } from '../enums/client-core-test-slot.enum.js';

/**
 * One client-core test template under `runtime/tests/`, and the slots it marks.
 */
export interface IClientCoreTestTemplate {
  /** The template's path inside `runtime/tests/`, which is also its path inside the SDK's `tests/`. */
  path: string;
  /** The slots the template marks: each exactly once, and no other. */
  slots: readonly ClientCoreTestSlot[];
  /**
   * Whether the SDK gets this test: absent for a test every SDK gets. A test of something an SDK may
   * lack, such as pages or an idempotency header, is written only for an SDK that has it.
   */
  isWrittenFor?: (model: ISdkModel) => boolean;
}
