import type { IRuntimePlaceholder } from '../interfaces/i-runtime-placeholder.js';

/**
 * The prefix of the base class the client class extends, `Base<Client>`, after the reference SDK's
 * `BaseAnthropic` (D62).
 */
export const clientBaseClassPrefix = 'Base';

/** The prefix of the type `src/tree-shakable.ts` names a client with some resources: `Partial<Client>`. */
const partialClientPrefix = 'Partial';

/**
 * The runtime's placeholder class names, renamed for one SDK in every runtime file it ships and in the
 * client base template: `BaseStainlexClient` → `Base<Client>`, `StainlexClient` → `<Client>` and
 * `StainlexError` → `<Client>Error` (F16), and `PartialStainlexClient` → `Partial<Client>` (F21, M5c task
 * 507). A whole-word match never finds `StainlexClient` inside `BaseStainlexClient` or
 * `PartialStainlexClient`, so the order does not matter.
 */
export const runtimePlaceholders: readonly IRuntimePlaceholder[] = [
  { pattern: /\bBaseStainlexClient\b/g, prefix: clientBaseClassPrefix, suffix: '' },
  { pattern: /\bStainlexClient\b/g, prefix: '', suffix: '' },
  { pattern: /\bPartialStainlexClient\b/g, prefix: partialClientPrefix, suffix: '' },
  { pattern: /\bStainlexError\b/g, prefix: '', suffix: 'Error' },
];
