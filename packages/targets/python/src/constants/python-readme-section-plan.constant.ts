import { ReadmeSectionKind } from '@stainlex/writer-kit';

/**
 * The sections of the Python README, in order. The headings are O's (`O README.md@b90fe1f`: title,
 * Documentation, Installation, Usage, Async usage with aiohttp, Using types, Handling errors with
 * Retries and Timeouts, Advanced, Versioning, Requirements); Nested params, Pagination and File
 * uploads appear only when the SDK has them, in the order openai-python gives them
 * (`P README.md:418-537@03b3ec4`), UNCONFIRMED for a Stainless README with all three.
 */
export const pythonReadmeSectionPlan: readonly ReadmeSectionKind[] = [
  ReadmeSectionKind.introduction,
  ReadmeSectionKind.attribution,
  ReadmeSectionKind.documentation,
  ReadmeSectionKind.installation,
  ReadmeSectionKind.usage,
  ReadmeSectionKind.asyncUsage,
  ReadmeSectionKind.usingTypes,
  ReadmeSectionKind.pagination,
  ReadmeSectionKind.nestedParams,
  ReadmeSectionKind.fileUploads,
  ReadmeSectionKind.errors,
  ReadmeSectionKind.retries,
  ReadmeSectionKind.timeouts,
  ReadmeSectionKind.advancedUsage,
  ReadmeSectionKind.logging,
  ReadmeSectionKind.nullOrMissing,
  ReadmeSectionKind.rawResponses,
  ReadmeSectionKind.undocumentedRequests,
  ReadmeSectionKind.httpAgent,
  ReadmeSectionKind.httpResources,
  ReadmeSectionKind.versioning,
  ReadmeSectionKind.requirements,
];
