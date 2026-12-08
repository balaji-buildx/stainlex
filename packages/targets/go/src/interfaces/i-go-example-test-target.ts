import type { IMethodModel, IReadmeExampleModel } from '@stainlex/sdk-model';

import type { IGoWrittenResource } from './i-go-written-resource.js';

/** A README example a generated Go test calls (M5b task 466), with the written method it names. */
export interface IGoExampleTestTarget {
  /** The example: its slot, its method and its params. */
  example: IReadmeExampleModel;
  /** The written resource that holds the method. */
  resource: IGoWrittenResource;
  /** The method, written and not only streaming. */
  method: IMethodModel;
}
