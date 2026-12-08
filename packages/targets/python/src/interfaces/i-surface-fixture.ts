import type { ISurfaceChecklistItem } from './i-surface-checklist-item.js';
import type { ISurfaceConfigInsertion } from './i-surface-config-insertion.js';
import type { ISurfaceModuleRename } from './i-surface-module-rename.js';

/**
 * One SDK of the F22 structural checklist (test support, M5 task 428): a committed Stainless config,
 * the pinned spec and the pinned reference SDK it is compared with.
 */
export interface ISurfaceFixture {
  /** The SDK's name in test titles and in the refusal ledger. */
  readonly name: string;
  /** The reference fixture's directory below `test/reference/`, holding `reference.json`. */
  readonly referenceDirectory: string;
  /** The Stainless config, relative to the repository root. */
  readonly configPath: string;
  /**
   * A `targets.python` entry to add to a config that has none (the derived Anthropic config), or
   * `null` to build the config as committed.
   */
  readonly pythonTargetOverlay: string | null;
  /**
   * The models added to a derived config that leaves them out, where the pinned SDK writes them as
   * modules of their own (controller ruling on `anthropic_beta`, task 481); none for a config built
   * as committed.
   */
  readonly configInsertions: readonly ISurfaceConfigInsertion[];
  /**
   * Whether the config is trimmed to some of the pinned SDK's resources (the derived Anthropic
   * config), so only the modules stainlex writes are compared: each must be one the pinned SDK has.
   */
  readonly isTrimmedConfig: boolean;
  /** The Python package name, the directory below `src/`. */
  readonly packageName: string;
  /**
   * The top-level resources the recorded reduction drops so the rest is written (none when the
   * whole config is written), or `null` when no reduction leaves a writable SDK and every checklist
   * item is not written.
   */
  readonly droppedResources: readonly string[] | null;
  /**
   * The pinned SDK's modules the reduction removes, listed one by one so that no prefix filter can
   * hide a module stainlex writes elsewhere.
   */
  readonly removedModules: readonly string[];
  /**
   * The pinned SDK's modules that nothing in it imports or lists, left behind by an earlier config
   * (each cited on the F22 surface page), which stainlex does not write.
   */
  readonly staleModules: readonly string[];
  /**
   * Modules stainlex writes that the pinned SDK lacks because its generator is older: the runtime
   * follows a newer vintage (each entry cited on the F22 surface page).
   */
  readonly runtimeVintageModules: readonly string[];
  /** The pinned SDK's modules stainlex writes under another name, each a gap a later task owns. */
  readonly moduleNameGaps: readonly ISurfaceModuleRename[];
  /**
   * The pinned SDK's exception classes beyond the stock ones (topic 9), which its own code adds and
   * stainlex does not write.
   */
  readonly customExceptionClasses: readonly string[];
  /** The checklist items with the pinned lines that show them. */
  readonly checklist: readonly ISurfaceChecklistItem[];
}
