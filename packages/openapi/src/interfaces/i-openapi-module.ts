import type { InputHashService } from '../services/input-hash.service.js';
import type { ReferenceResolverService } from '../services/reference-resolver.service.js';
import type { SpecLoaderService } from '../services/spec-loader.service.js';
import type { SpecPointerService } from '../services/spec-pointer.service.js';
import type { TransformTargetService } from '../services/transform-target.service.js';

/**
 * The services the openapi package wires up, handed to the composition root.
 */
export interface IOpenapiModule {
  /**
   * Reads a spec, bundling the files its relative references reach, into a typed document with a
   * position for every node in its own file.
   */
  specLoaderService: SpecLoaderService;
  /** Resolves an internal `$ref` and reports one that cannot be resolved. */
  referenceResolverService: ReferenceResolverService;
  /** Hashes the spec's source files for `openapi_spec_hash`, and the config's bytes (D24). */
  inputHashService: InputHashService;
  /**
   * Writes and reads JSON pointers: the one place that knows pointer syntax, shared with callers
   * that locate a spec node or build a `$ref`.
   */
  specPointerService: SpecPointerService;
  /**
   * Evaluates JSONPath expressions in the dialect transforms use, for config values that select a
   * spec node by query, such as a model's `openapi_uri` (F7).
   */
  transformTargetService: TransformTargetService;
}
