import {
  type IModelDefinition,
  type IModelTypeReference,
  type IPropertyModel,
  type IUnionTypeReference,
  type TypeReference,
  TypeReferenceKind,
} from '@stainlex/sdk-model';

import { typescriptTarget } from './typescript-target.constant.js';

/**
 * Finds the written declared model a model reference names.
 *
 * @param name - the model's name.
 * @param models - the SDK model's declared models.
 * @returns the model, or `null` when no written model has the name.
 */
const findWrittenModel = (
  name: string,
  models: readonly IModelDefinition[],
): IModelDefinition | null =>
  models.find(
    (definition) =>
      definition.name === name && !definition.excludedTargets.includes(typescriptTarget),
  ) ?? null;

/**
 * Whether one of some properties is the named one and TypeScript writes it.
 *
 * @param properties - an object's or a model's properties.
 * @param propertyName - the wire name.
 */
const hasWrittenProperty = (properties: readonly IPropertyModel[], propertyName: string): boolean =>
  properties.some(
    ({ wireName, excludedTargets }) =>
      wireName === propertyName && !excludedTargets.includes(typescriptTarget),
  );

/**
 * Writes a reference to a declared model by name, as a model's `aliasOf` names it.
 *
 * @param name - the model's name.
 */
const toModelReference = (name: string): IModelTypeReference => ({
  kind: TypeReferenceKind.model,
  name,
  isNullable: false,
  isEmptyObject: false,
});

/**
 * Lists the variants of a union TypeScript writes.
 *
 * @param union - the union.
 */
const listWrittenVariants = (union: IUnionTypeReference): TypeReference[] =>
  union.variants
    .filter(({ excludedTargets }) => !excludedTargets.includes(typescriptTarget))
    .map(({ type }) => type);

/**
 * Whether a type is written as an object type, or a union of them, with no `null`: what the runtime's
 * `ServerEvent extends object` and `Query extends object` accept (task 76).
 *
 * @param type - the event union or the query.
 * @param models - the SDK model's declared models, which a model reference is read through.
 * @param seen - the models already followed, so a cycle ends; empty from outside.
 * @returns `true` for a non-nullable object, a model that is one, or a union of them all, its
 *   variants TypeScript leaves out not counted.
 */
export const isObjectEventType = (
  type: TypeReference,
  models: readonly IModelDefinition[],
  seen: ReadonlySet<string> = new Set(),
): boolean => {
  if (type.kind === TypeReferenceKind.object) {
    return !type.isNullable;
  }
  if (type.kind === TypeReferenceKind.model) {
    return isObjectModel(type, models, seen);
  }
  if (type.kind !== TypeReferenceKind.union || type.isNullable) {
    return false;
  }
  const variants = listWrittenVariants(type);
  return (
    variants.length > 0 && variants.every((variant) => isObjectEventType(variant, models, seen))
  );
};

/**
 * Whether a model reference is written as an object type: a non-nullable reference to a written
 * model that is an object, or aliases or is a type that is one.
 *
 * @param reference - the model reference.
 * @param models - the SDK model's declared models.
 * @param seen - the models already followed, so a cycle ends.
 */
const isObjectModel = (
  reference: IModelTypeReference,
  models: readonly IModelDefinition[],
  seen: ReadonlySet<string>,
): boolean => {
  const definition = findWrittenModel(reference.name, models);
  if (reference.isNullable || seen.has(reference.name) || definition === null) {
    return false;
  }
  const followed = new Set([...seen, reference.name]);
  if (definition.aliasOf !== null) {
    return isObjectEventType(toModelReference(definition.aliasOf), models, followed);
  }
  return (
    definition.nonObjectType === null ||
    isObjectEventType(definition.nonObjectType, models, followed)
  );
};

/**
 * Whether every written variant of a type declares a property: what the runtime's
 * `Discriminator extends keyof ServerEvent` needs, since a union's keys are only those every variant
 * shares (task 76).
 *
 * @param type - the server event union, or one of its variants.
 * @param propertyName - the discriminator's wire name, for example `type`.
 * @param models - the SDK model's declared models, which a model reference is read through, its
 *   composed models included.
 * @param seen - the models already followed, so a cycle ends; empty from outside.
 * @returns `true` when the property is written on every variant, at any depth of composition.
 */
export const declaresEventProperty = (
  type: TypeReference,
  propertyName: string,
  models: readonly IModelDefinition[],
  seen: ReadonlySet<string> = new Set(),
): boolean => {
  if (type.kind === TypeReferenceKind.union) {
    return listWrittenVariants(type).every((variant) =>
      declaresEventProperty(variant, propertyName, models, seen),
    );
  }
  if (type.kind === TypeReferenceKind.model) {
    return declaresModelProperty(type, propertyName, models, seen);
  }
  return (
    type.kind === TypeReferenceKind.object &&
    (hasWrittenProperty(type.properties, propertyName) ||
      type.composedModels.some((composed) =>
        declaresEventProperty(composed, propertyName, models, seen),
      ))
  );
};

/**
 * Whether a written model declares a property: among its own properties, or through what it
 * composes, aliases or is.
 *
 * @param reference - the model reference.
 * @param propertyName - the property's wire name.
 * @param models - the SDK model's declared models.
 * @param seen - the models already followed, so a cycle ends.
 */
const declaresModelProperty = (
  reference: IModelTypeReference,
  propertyName: string,
  models: readonly IModelDefinition[],
  seen: ReadonlySet<string>,
): boolean => {
  const definition = findWrittenModel(reference.name, models);
  if (seen.has(reference.name) || definition === null) {
    return false;
  }
  const followed = new Set([...seen, reference.name]);
  const heldTypes: TypeReference[] = [
    ...definition.composedModels,
    ...(definition.nonObjectType === null ? [] : [definition.nonObjectType]),
    ...(definition.aliasOf === null ? [] : [toModelReference(definition.aliasOf)]),
  ];
  return (
    hasWrittenProperty(definition.properties, propertyName) ||
    heldTypes.some((held) => declaresEventProperty(held, propertyName, models, followed))
  );
};
