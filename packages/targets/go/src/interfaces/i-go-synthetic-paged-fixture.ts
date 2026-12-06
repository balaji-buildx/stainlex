import type { IGoPinnedReference } from './i-go-pinned-reference.js';
import type { IGoSurfacePinnedLine } from './i-go-surface-pinned-line.js';

/**
 * A synthetic paged API in the shape of one pinned SDK's paged list, so the F23 checklist's
 * `ListAutoPaging` item is read against the pin where the pinned SDK itself does not build (test
 * support, M5b task 469, fix round 1).
 */
export interface IGoSyntheticPagedFixture extends IGoPinnedReference {
  /** The fixture's name in test titles. */
  readonly name: string;
  /** The OpenAPI spec, as YAML. */
  readonly spec: string;
  /** The Stainless config, as YAML, with its `go` target. */
  readonly config: string;
  /** The pinned lines the written SDK must hold, each read first against the pin. */
  readonly lines: readonly IGoSurfacePinnedLine[];
}
