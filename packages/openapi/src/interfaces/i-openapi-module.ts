import type { InputHashService } from '../services/input-hash.service.js';
import type { ReferenceResolverService } from '../services/reference-resolver.service.js';
import type { SpecLoaderService } from '../services/spec-loader.service.js';

/**
 * The services the openapi package wires up, handed to the composition root.
 */
export interface IOpenapiModule {
  /** Reads one spec file into a typed document with a position for every node. */
  specLoaderService: SpecLoaderService;
  /** Resolves an internal `$ref` and reports one that cannot be resolved. */
  referenceResolverService: ReferenceResolverService;
  /** Hashes the spec's raw bytes for `openapi_spec_hash` (D24). */
  inputHashService: InputHashService;
}
