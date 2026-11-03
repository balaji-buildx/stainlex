import type { BenchmarkHttpVerb } from './benchmark-http-verb.js';

/**
 * One method of the derived config, with the operation it came from.
 */
export interface IDerivedMethod {
  /** The method's resource: the snake_case of its operation's first tag. */
  resourceName: string;
  /** The method's name: the snake_case of its `operationId`, numbered when it clashes. */
  methodName: string;
  /** The operation's HTTP verb, lower-case. */
  verb: BenchmarkHttpVerb;
  /** The operation's path template. */
  path: string;
}
