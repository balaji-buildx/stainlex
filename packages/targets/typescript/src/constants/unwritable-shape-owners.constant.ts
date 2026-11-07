import { type IUnwritableShape, UnwritableShapeKind } from '@stainlex/writer-kit';

/**
 * The feature, and the milestone in the phase 1 plan, that teaches the TypeScript writer each shape
 * it cannot write yet (design §3B, §3C).
 *
 * @remarks
 * Declared once, so every `Unsupported/NotYetWritten` of one kind names the same owner. An owner the
 * plan does not pin (the HTTP verbs, the media types, the layout collisions, the client member
 * collisions, a type nested past `typeNestingLimit`) is the
 * closest feature page's, UNCONFIRMED (D38). Since M2b task 69, an NDJSON request body waits for M3
 * (M2-Q22), and an `x-stainless-only` conflict between generated targets for phase 2 (MB-5). Since
 * M2b task 73 streaming methods are written; the forms it does not write wait for M3 (UNCONFIRMED,
 * the plan pins no owner for them). A Param form name another type already has (TS-2) waits for
 * phase 2 under F7 (OD-58.2).
 */
const ownerByKind: Readonly<Record<UnwritableShapeKind, string>> = {
  [UnwritableShapeKind.jsonBodyWithoutFields]: 'F19 (phase 2)',
  [UnwritableShapeKind.fileInDeclaredModel]: 'F15 (M2)',
  [UnwritableShapeKind.httpMethod]: 'F21 (M2)',
  [UnwritableShapeKind.nonJsonRequestBody]: 'F15 (M3)',
  [UnwritableShapeKind.paginatedMultipartBody]: 'F15 (M3)',
  [UnwritableShapeKind.excludedMediaType]: 'F15 (phase 2)',
  [UnwritableShapeKind.excludedResponseMediaType]: 'F15 (phase 2)',
  [UnwritableShapeKind.namingOverride]: 'F7 (M2)',
  [UnwritableShapeKind.paramsLocation]: 'F19 (phase 2)',
  [UnwritableShapeKind.unsafeLocalName]: 'F21 (M2)',
  [UnwritableShapeKind.duplicateParamsField]: 'F21 (M2)',
  [UnwritableShapeKind.intersection]: 'F21 (M2)',
  [UnwritableShapeKind.indexSignatureConflict]: 'F21 (M2)',
  [UnwritableShapeKind.aliasCycle]: 'F21 (M2)',
  [UnwritableShapeKind.hiddenModel]: 'F21 (M2)',
  [UnwritableShapeKind.excludedModelUsed]: 'F21 (M2)',
  [UnwritableShapeKind.contentSerialisedParameter]: 'F19 (phase 2)',
  [UnwritableShapeKind.pathParameterType]: 'F19 (phase 2)',
  [UnwritableShapeKind.headerParameterType]: 'F19 (phase 2)',
  [UnwritableShapeKind.customResource]: 'F37 (phase 2)',
  [UnwritableShapeKind.filePathCollision]: 'F21 (M2)',
  [UnwritableShapeKind.clientMemberCollision]: 'F21 (M2)',
  [UnwritableShapeKind.unsupportedSecurityScheme]: 'F11 (phase 2)',
  [UnwritableShapeKind.misplacedAuthKey]: 'F11 (phase 2)',
  [UnwritableShapeKind.missingCredentialOption]: 'F11 (phase 2)',
  [UnwritableShapeKind.authBoundTransport]: 'F11 (phase 2)',
  [UnwritableShapeKind.duplicateAuthHeader]: 'F11 (phase 2)',
  [UnwritableShapeKind.nonStringEnvironmentOption]: 'F10 (phase 2)',
  [UnwritableShapeKind.protocolRelativeEnvironment]: 'F10 (phase 2)',
  [UnwritableShapeKind.pathTransportTypeMismatch]: 'F10 (phase 2)',
  [UnwritableShapeKind.nestingDepth]: 'F21 (M2)',
  [UnwritableShapeKind.unsatisfiableComposition]: 'F35 (phase 2)',
  [UnwritableShapeKind.emptyUnion]: 'F7 (M2)',
  [UnwritableShapeKind.testValue]: 'F35 (phase 2)',
  [UnwritableShapeKind.webSocketPathParameter]: 'F14 (M3)',
  [UnwritableShapeKind.webSocketEventShape]: 'F14 (M3)',
  [UnwritableShapeKind.webSocketTypeNameClash]: 'F14 (M3)',
  [UnwritableShapeKind.streamingMethodShape]: 'F14 (M3)',
  [UnwritableShapeKind.webhookKeyOptionType]: 'F17 (phase 2)',
  [UnwritableShapeKind.webhookEventTypeNameClash]: 'F17 (phase 2)',
  [UnwritableShapeKind.paramVariantTypeNameClash]: 'F7 (phase 2)',
};

/**
 * Describes one shape the TypeScript writer cannot write yet, with its owner.
 *
 * @param kind - what kind of shape it is.
 * @param specPointer - the spec node it comes from, or `null` for a shape only the config makes.
 * @param description - what it is, naming its subject, for example `method accounts.card: …`.
 * @param configKeyPath - the config key that makes a shape with no spec node, or `null`.
 * @returns the shape, for `TypeScriptWriter.findUnwritableShapes`.
 */
export const toUnwritableShape = (
  kind: UnwritableShapeKind,
  specPointer: string | null,
  description: string,
  configKeyPath: string | null = null,
): IUnwritableShape => ({
  kind,
  specPointer,
  configKeyPath,
  owner: ownerByKind[kind],
  description,
});
