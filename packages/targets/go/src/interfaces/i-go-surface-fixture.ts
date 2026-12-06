import type { GoSurface } from '../enums/go-surface.enum.js';
import type { IGoSurfaceChecklistItem } from './i-go-surface-checklist-item.js';

/**
 * One pinned Go SDK the F23 structural checklist is retargeted to (M5 design §4, F23-2; test
 * support, M5b task 469).
 */
export interface IGoSurfaceFixture {
  /** The SDK's name in test titles, for example `hypeman-go`. */
  readonly name: string;
  /** The pin's directory below `test/reference/`, holding its `reference.json`. */
  readonly referenceDirectory: string;
  /** The surface the pinned SDK shows, and the one its build selects. */
  readonly surface: GoSurface;
  /**
   * The committed config the SDK is built from, relative to the repository root, or `null` when
   * no pinned spec exists to build it with.
   */
  readonly configPath: string | null;
  /**
   * The `go` target block added under `targets:` when the config has none, or `null` when the
   * config's own `go` target is built.
   */
  readonly goTargetOverlay: string | null;
  /** The checklist items, each with the pinned lines that show it. */
  readonly checklist: readonly IGoSurfaceChecklistItem[];
  /**
   * The pinned `.go` files outside `lib/` that stainlex does not write, listed one by one: the
   * runtime packages' own unit tests.
   */
  readonly unwrittenRuntimeTests: readonly string[];
}
