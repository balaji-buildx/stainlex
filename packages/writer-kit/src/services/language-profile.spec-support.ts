import { ArtefactKind } from '../enums/artefact-kind.enum.js';
import type { ILanguageProfile } from '../ports/language-profile.port.js';

/**
 * Builds a language profile for a stub target, for specs that need a second writer beside
 * TypeScript: every name as given, every literal as `String(value)`, and nothing written beyond
 * the methods and webhook-unwrap methods it is handed; every artefact is written.
 *
 * @param target - the stub's target name, e.g. `stub`.
 * @returns the profile.
 */
export function createStubLanguageProfile(target: string): ILanguageProfile {
  return {
    target,
    clientMethodsFilePath: 'client',
    artefactSupport: { writtenArtefacts: Object.values(ArtefactKind), owner: 'stub' },
    toMemberName: (name) => name,
    toArgumentName: (name) => name,
    toClientOptionName: (name) => name,
    isClientOptionNameFree: () => true,
    toPropertyKey: (name) => name,
    toTypeName: (name) => name,
    toTitleWords: (name) => name,
    toPageAliasName: (itemName) => `${itemName}sPage`,
    toWebhookEventTypeName: (resourceClassName) => `${resourceClassName}Event`,
    toScalarLiteral: (value) => String(value),
    findWrittenStreaming: ({ streaming }) => streaming,
    listWrittenResources: () => [],
    listWrittenMethods: (methods) => [...methods],
    listWrittenWebhookMethods: ({ webhookUnwrapMethods }) => [...webhookUnwrapMethods],
    listWrittenModels: () => [],
    listModelOnlyResourcePaths: () => [],
    toModelOnlyFilePath: (resourcePath) => resourcePath.join('/'),
    isStreamedResponseKind: () => false,
    findResponseBodyTypeName: () => null,
  };
}
