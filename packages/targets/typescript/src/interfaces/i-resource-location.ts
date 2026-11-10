import type { IWrittenResource } from '@stainlex/writer-kit';

/**
 * Where one written resource's files go in the TypeScript SDK, in the layout of a Stainless SDK
 * (`src/resources/messages/batches.ts`). Its class name is PascalCase (`Cards`) and its property
 * path camelCase (`client.accounts.cards`).
 */
export interface IResourceLocation extends IWrittenResource {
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
