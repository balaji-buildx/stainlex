import type { ISdkModel } from '@stainlex/sdk-model';

/** Where an `api.md` line finds a method's own class: the SDK model and the method's resource file. */
export interface IApiMdClassSource {
  /** The SDK model. */
  model: ISdkModel;
  /** The method's resource file, whose `types/` package holds the class. */
  filePath: string;
}
