import type { ITypeScope } from './i-type-scope.js';

/**
 * Where `TypeShapeService.listRequestScalarShapes` is in the types a generated test fills.
 */
export interface IRequestScalarWalk {
  /** Where the type is written: a request position at a parameter, a response scope inside a model. */
  scope: ITypeScope;
  /** The declared models already walked, so a model met twice, or on a cycle, counts once. */
  visitedModels: Set<string>;
}
