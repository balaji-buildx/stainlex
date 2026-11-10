import type { IYamlComment } from '@stainlex/source-positions';

import type { IInitConfig } from '../interfaces/i-init-config.js';

/**
 * The optional help `init` may ask for, such as name suggestions from a language model (D13).
 *
 * @remarks
 * Off by default: stainlex ships no provider, so a front end registers none and `init` calls nothing.
 * A provider sees the finished guess and can only answer with comment lines. The emitter writes them
 * as whole `#` lines above a key, so a provider can change no value and the data `init` writes is
 * byte-identical with or without one (P3).
 */
export interface IAssistProvider {
  /**
   * Suggests comments for the finished guess.
   *
   * @param config - a copy of the config `init` proposes, exactly as it will be written.
   * @returns the comments to add, each above the key its path names; a path that names no key is
   *   ignored.
   */
  suggestComments(config: IInitConfig): readonly IYamlComment[];
}
