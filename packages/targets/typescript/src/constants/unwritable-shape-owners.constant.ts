import { type IUnwritableShape, UnwritableShapeKind } from '@stainlex/writer-kit';

/**
 * The feature, and the milestone in the phase 1 plan, that teaches the TypeScript writer each shape
 * it cannot write yet (design §3B, §3C).
 *
 * @remarks
 * Declared once, so every `Unsupported/NotYetWritten` of one kind names the same owner. An owner the
 * plan does not pin (the HTTP verbs, the media types, the layout collisions, the client member
 * collisions, a `$ref` the SDK model cannot follow, a type nested past `typeNestingLimit`) is the
 * closest feature page's, UNCONFIRMED (D38).
 */
const ownerByKind: Readonly<Record<UnwritableShapeKind, string>> = {
  [UnwritableShapeKind.jsonBodyWithoutFields]: 'F19 (M1b)',
  [UnwritableShapeKind.unresolvedReference]: 'F1 (M1b)',
  [UnwritableShapeKind.httpMethod]: 'F21 (M2)',
  [UnwritableShapeKind.nonJsonRequestBody]: 'F15 (M2)',
  [UnwritableShapeKind.nonJsonResponse]: 'F14, F15 (M2)',
  [UnwritableShapeKind.sentDefault]: 'F19 (M1b)',
  [UnwritableShapeKind.excludedMediaType]: 'F8 (M1b)',
  [UnwritableShapeKind.namingOverride]: 'F7 (M1b)',
  [UnwritableShapeKind.wholeBodyParameter]: 'F19 (M1b)',
  [UnwritableShapeKind.requiredConstant]: 'F19 (M1b)',
  [UnwritableShapeKind.positionalOutsidePath]: 'F6, F21 (M1b)',
  [UnwritableShapeKind.nonPositionalPathParameter]: 'F6, F21 (M1b)',
  [UnwritableShapeKind.paramsLocation]: 'F19 (M1b)',
  [UnwritableShapeKind.unnamedParams]: 'F7 (M1b)',
  [UnwritableShapeKind.union]: 'F21 (M1b)',
  [UnwritableShapeKind.emptyObject]: 'F19 (M1b)',
  [UnwritableShapeKind.intersection]: 'F21 (M1b)',
  [UnwritableShapeKind.composition]: 'F21 (M1b)',
  [UnwritableShapeKind.propertiesWithAdditionalProperties]: 'F7 (M1b)',
  [UnwritableShapeKind.paramsModel]: 'F21 (M1b)',
  [UnwritableShapeKind.nonObjectModel]: 'F21 (M1b)',
  [UnwritableShapeKind.arraySuffix]: 'F21 (M1b)',
  [UnwritableShapeKind.hiddenModel]: 'F21 (M2)',
  [UnwritableShapeKind.excludedModelUsed]: 'F21 (M2)',
  [UnwritableShapeKind.customResource]: 'F37 (phase 2)',
  [UnwritableShapeKind.filePathCollision]: 'F21 (M2)',
  [UnwritableShapeKind.clientMemberCollision]: 'F21 (M2)',
  [UnwritableShapeKind.securityScheme]: 'F11 (M1b)',
  [UnwritableShapeKind.multipleSecuritySchemes]: 'F11 (M1b)',
  [UnwritableShapeKind.authKeyword]: 'F11 (M1b)',
  [UnwritableShapeKind.noEnvironment]: 'F10 (M2)',
  [UnwritableShapeKind.noPackageName]: 'F34 (M2)',
  [UnwritableShapeKind.nestingDepth]: 'F21 (M2)',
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
