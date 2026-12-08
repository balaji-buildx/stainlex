import type { IClientModel } from '@stainlex/sdk-model';

import type { IRuntimePlaceholder } from '../interfaces/i-runtime-placeholder.js';

/**
 * The prefix of the base class the client class extends under `enable_treeshaking`, `Base<Client>`,
 * after the reference SDKs' `BaseBelieve` and `BaseAnthropic` (D62, narrowed by H-M7 13).
 */
export const clientBaseClassPrefix = 'Base';

/** The prefix of the type `src/tree-shakable.ts` names a client with some resources: `Partial<Client>`. */
const partialClientPrefix = 'Partial';

/**
 * The runtime's placeholder class names, renamed for one SDK in every runtime file it ships and in the
 * client base template: `BaseStainlexClient` → `Base<Client>` (the client class itself without
 * `enable_treeshaking`, `toClientBaseClassName`), `StainlexClient` → `<Client>` and
 * `StainlexError` → `<Client>Error` (F16), and `PartialStainlexClient` → `Partial<Client>` (F21, M5c task
 * 507). A whole-word match never finds `StainlexClient` inside `BaseStainlexClient` or
 * `PartialStainlexClient`, so the order does not matter.
 */
export const runtimePlaceholders: readonly IRuntimePlaceholder[] = [
  {
    pattern: /\bBaseStainlexClient\b/g,
    prefix: clientBaseClassPrefix,
    suffix: '',
    isClientBase: true,
  },
  { pattern: /\bStainlexClient\b/g, prefix: '', suffix: '', isClientBase: false },
  {
    pattern: /\bPartialStainlexClient\b/g,
    prefix: partialClientPrefix,
    suffix: '',
    isClientBase: false,
  },
  { pattern: /\bStainlexError\b/g, prefix: '', suffix: 'Error', isClientBase: false },
];

/**
 * Names the class the runtime types its client as: `Base<Client>` in an SDK with
 * `enable_treeshaking`, where the client class extends it (B `src/client.ts@e335bef`, AN), and the
 * client class itself without it, which then holds the request loop (H, I, G, K, C, F and OA
 * `cf810ed5`; H-M7 13).
 *
 * @param client - the client model: its class name and whether tree shaking is on.
 * @returns the class name.
 */
export const toClientBaseClassName = (client: IClientModel): string =>
  client.isTreeShakable ? `${clientBaseClassPrefix}${client.className}` : client.className;
