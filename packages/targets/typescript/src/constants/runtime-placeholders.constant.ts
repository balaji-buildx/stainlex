import type { IRuntimePlaceholder } from '../interfaces/i-runtime-placeholder.js';

/**
 * The prefix of the base class the client class extends, `Base<Client>`, after the reference SDK's
 * `BaseAnthropic` (D62).
 */
export const clientBaseClassPrefix = 'Base';

/**
 * The runtime's placeholder class names, renamed for one SDK in every runtime file it ships and in the
 * client base template: `BaseStainlexClient` → `Base<Client>`, `StainlexClient` → `<Client>` and
 * `StainlexError` → `<Client>Error` (F16). A whole-word match never finds `StainlexClient` inside
 * `BaseStainlexClient`, so the order does not matter.
 */
export const runtimePlaceholders: readonly IRuntimePlaceholder[] = [
  { pattern: /\bBaseStainlexClient\b/g, prefix: clientBaseClassPrefix, suffix: '' },
  { pattern: /\bStainlexClient\b/g, prefix: '', suffix: '' },
  { pattern: /\bStainlexError\b/g, prefix: '', suffix: 'Error' },
];
