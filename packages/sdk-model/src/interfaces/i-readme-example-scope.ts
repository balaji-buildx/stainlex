import type { IModelDeclarationContext } from './i-model-declaration-context.js';
import type { IReadmeExampleSource } from './i-readme-example-source.js';

/**
 * What every README example slot is resolved against: the methods it may call and the models their
 * parameters refer to, and where it reports.
 */
export interface IReadmeExampleScope extends IReadmeExampleSource {
  /** The config and the collector. */
  context: IModelDeclarationContext;
  /** The targets generated, each of which must write the method. */
  generatedTargets: readonly string[];
}
