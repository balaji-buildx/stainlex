import type { IMethodModel } from '../interfaces/i-method-model.js';

/** What a freshly bound method has before its config's attributes are read over it (F6, F34, F35). */
export const configAttributeDefaults: Pick<
  IMethodModel,
  'isDocumented' | 'skipTestReason' | 'pythonSkipTestReason' | 'docsResponseProperty'
> = {
  isDocumented: true,
  skipTestReason: null,
  pythonSkipTestReason: null,
  docsResponseProperty: null,
};
