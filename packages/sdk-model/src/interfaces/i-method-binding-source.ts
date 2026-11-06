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
  /**
   * The JSON pointer of the `x-stainless-method` that declares it (F8), where its findings are
   * located, `<pointer>/<key>` for a key; `null` for a method the config declares, whose findings
   * are located at its config key.
   */
  annotationPointer: string | null;
}
