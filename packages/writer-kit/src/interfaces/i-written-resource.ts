import type { IResourceModel } from '@stainlex/sdk-model';

/**
 * A resource a target writes, and where: what the README and `api.md` read of a target's layout.
 *
 * @remarks
 * A target's own layout record extends this with what only its writer needs (TypeScript's
 * `IResourceLocation` adds the test file and the sub-resource directory).
 */
export interface IWrittenResource {
  /** The resource. */
  resource: IResourceModel;
  /** The snake_case names from the top-level resource down to this one, for example `accounts`, `cards`. */
  names: readonly string[];
  /** Its class name in the target, for example `Cards`. */
  className: string;
  /**
   * The client properties that reach it, cased by the target, from the top-level resource down, for
   * example `accounts`, `cards` for TypeScript's `client.accounts.cards`.
   */
  propertyPath: readonly string[];
  /** The source file of its class and types, for example `src/resources/accounts/cards.ts`. */
  filePath: string;
}
