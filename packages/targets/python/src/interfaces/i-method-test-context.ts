import type { IModelDefinition } from '@stainlex/sdk-model';
import type { IWrittenResource } from '@stainlex/writer-kit';

import type { IResourceMethodContext } from './i-resource-method-context.js';

/**
 * What writing one method's generated tests depends on (`PythonMethodTestService`, F35).
 */
export interface IMethodTestContext {
  /** The resource the method belongs to, whose property path the call walks. */
  location: IWrittenResource;
  /** The client's class name: `Acme`, its async twin `AsyncAcme`. */
  clientClassName: string;
  /** The variable the result is held in: the resource's last name, singular (`card`). */
  resultName: string;
  /** The written models, by name. */
  modelsByName: ReadonlyMap<string, IModelDefinition>;
  /** Whether `settings.disable_mock_tests` skips every resource test (`ITestSettingsModel`). */
  isMockTestDisabled: boolean;
  /** The method reader's context, without the sync or async choice. */
  methodContext: Omit<IResourceMethodContext, 'isAsync'>;
}
