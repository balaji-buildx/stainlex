import type { ISpecDocument } from '@stainlex/openapi';
import type { ISdkModel } from '@stainlex/sdk-model';

/**
 * The SDK model and the raw spec it was built from (F48, appendix D.2): `call` steps find their method in the model,
 * and `matchesSchema` reads the response schema from the spec at the method's `specPointer` (appendix A.6).
 */
export interface IMonitorApiModel {
  /** The SDK model. */
  model: ISdkModel;
  /** The loaded spec. */
  spec: ISpecDocument;
}
