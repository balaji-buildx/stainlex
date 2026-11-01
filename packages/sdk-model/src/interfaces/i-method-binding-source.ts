import type { IMethodConfig } from '@stainlex/config';

/**
 * What the config says about one `http` method being bound to its endpoint (F6).
 *
 * @remarks
 * Grouped because they travel together from the resource mapping into the binding and on to the
 * parameter and response builders, which read the method's own keys and locate its findings.
 */
export interface IMethodBindingSource {
  /** Its resource's type prefix (F7). */
  typePrefix: string;
  /** Its config key tokens, ending with its name. */
  methodTokens: readonly string[];
  /** Its declaration, the shorthand read as an object with that `endpoint`. */
  declaration: IMethodConfig;
}
