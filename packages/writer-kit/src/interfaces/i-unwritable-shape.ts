import type { UnwritableShapeKind } from '../enums/unwritable-shape-kind.enum.js';

/**
 * One shape of the SDK model a target writer cannot write yet, found before anything is written
 * (design §3C).
 *
 * @remarks
 * Core raises one `Unsupported/NotYetWritten` Error per shape, at the SDK-model stage, in `lint` and
 * `build` alike, and does not build that target (G22, G47-I5).
 */
export interface IUnwritableShape {
  /** What kind of shape it is. */
  kind: UnwritableShapeKind;
  /**
   * The JSON pointer of the spec node it comes from, which locates the finding; `null` for a shape
   * only the config makes, such as a `custom: true` resource or a client with no environment.
   */
  specPointer: string | null;
  /**
   * The config key that makes a shape only the config makes, which locates the finding when it has
   * no spec node, for example `environments` or `resources.accounts.custom`; `null` otherwise, or
   * when no one key makes it (a file path collision, a missing package name).
   */
  configKeyPath: string | null;
  /** The feature and milestone that write it, for example `F21 (M1b)`. */
  owner: string;
  /** What it is, naming its subject, for example `method accounts.card: params sent in path`. */
  description: string;
}
