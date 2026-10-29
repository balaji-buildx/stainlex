import type { IKeyPositionIndex, KeyPathService } from '@stainlex/config';

import type { IConfigKeyOrder } from '../interfaces/i-config-key-order.js';

/**
 * Reads the source order of a config's keys from its position index.
 *
 * @remarks
 * The validated config is a plain object, and JavaScript moves integer-like keys to the front of
 * one, so an environment named `2024` would jump ahead of `sandbox`. The position index lists key
 * paths in source order, so it is the one place order can come from (P3).
 */
export class ConfigKeyOrderService {
  /**
   * @param keyPathService - reads key paths back into tokens, quoted names included.
   */
  constructor(private readonly keyPathService: KeyPathService) {}

  /**
   * Indexes, once, the child key names of every mapping in a config.
   *
   * @param positions - the loaded config's position index.
   * @returns the key order. Each lookup is a map read, so building the whole SDK model reads the
   *   key paths once rather than once per resource.
   */
  index(positions: IKeyPositionIndex): IConfigKeyOrder {
    const childNamesByParent = new Map<string, string[]>();
    for (const keyPath of positions.keyPaths()) {
      const tokens = this.keyPathService.parse(keyPath);
      const name = tokens.at(-1);
      if (name === undefined || this.keyPathService.isIndexToken(name)) {
        continue;
      }
      const parentKey = this.keyPathService.format(tokens.slice(0, -1));
      const siblings = childNamesByParent.get(parentKey) ?? [];
      siblings.push(name);
      childNamesByParent.set(parentKey, siblings);
    }
    return {
      listChildNames: (parentTokens) =>
        childNamesByParent.get(this.keyPathService.format(parentTokens)) ?? [],
    };
  }
}
