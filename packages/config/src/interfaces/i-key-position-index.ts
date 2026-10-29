import type { IConfigLocation } from '@stainlex/diagnostics';

/**
 * Where every key of a loaded config sits, addressed by key path.
 *
 * @remarks
 * A key path is dotted (`client_settings.opts.api_key.type`), a sequence item is `[n]`
 * (`pagination[0].name`), and a name that itself contains `.`, `[`, `]` or `"` is written quoted
 * (`environments["eu.sandbox"]`), so every path names exactly one key.
 */
export interface IKeyPositionIndex {
  /**
   * Looks up a key.
   *
   * @param keyPath - the key path, as `keyPaths()` lists it.
   * @returns its location, or `null` when the config has no such key.
   */
  positionOf(keyPath: string): IConfigLocation | null;
  /**
   * Lists every key path, depth first in source order.
   *
   * @returns a parent always comes before its children, which the unhonoured-key report relies on.
   */
  keyPaths(): readonly string[];
}
