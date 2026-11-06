import type { IResourceModel } from '@stainlex/sdk-model';

/**
 * Where one written resource's files go in the TypeScript SDK, in the layout of a Stainless SDK
 * (`src/resources/messages/batches.ts`).
 */
export interface IResourceLocation {
  /** The resource. */
  resource: IResourceModel;
  /** The snake_case names from the top-level resource down to this one, for example `accounts`, `cards`. */
  names: readonly string[];
  /** Its class name, PascalCase, for example `Cards`. */
  className: string;
  /**
   * The client properties that reach it, camelCase, from the top-level resource down, for example
   * `accounts`, `cards` for `client.accounts.cards`.
   */
  propertyPath: readonly string[];
  /** The source file of its class and types, for example `src/resources/accounts/cards.ts`. */
  filePath: string;
  /**
   * Its endpoint test file, for example `tests/api-resources/accounts/cards.test.ts`, or `null` when
   * it has no written method, so no test file is empty (P6).
   */
  testFilePath: string | null;
  /**
   * Whether it has written sub-resources: then its file sits in a directory of its own name, beside
   * an `index.ts` re-exporting it and them, and a file of its name re-exports that index.
   */
  hasSubresources: boolean;
}
