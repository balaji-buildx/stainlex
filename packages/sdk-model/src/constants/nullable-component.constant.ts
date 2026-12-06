import { type IJsonObject, isJsonArray, isJsonObject, type JsonValue } from '@stainlex/config';
import type { ISpecDocument } from '@stainlex/openapi';

import { SpecWalkPosition } from '../enums/spec-walk-position.enum.js';
import { TypeReferenceKind } from '../enums/type-reference-kind.enum.js';
import type { TypeReference } from '../interfaces/i-type-reference.js';
import { isNullableSchema } from './null-schema.constant.js';

/** The prefix of a reference to a component schema, the only references a model is declared from. */
const componentSchemaPrefix = '#/components/schemas/';

/** The keys whose value is a schema, inside a schema. */
const schemaValueKeys: ReadonlySet<string> = new Set(['items', 'additionalProperties', 'not']);

/** The keys whose value is a list of schemas, inside a schema. */
const schemaListKeys: ReadonlySet<string> = new Set(['allOf', 'anyOf', 'oneOf']);

/** The keys whose value is free data, never a schema: an example, a default, a constant or a list. */
const opaqueKeys: ReadonlySet<string> = new Set([
  'example',
  'examples',
  'default',
  'enum',
  'const',
]);

/**
 * Gives the position of a child of a schema.
 *
 * @param key - the child's key.
 * @returns the child's position.
 */
function toSchemaChildPosition(key: string): SpecWalkPosition {
  if (key === 'properties') {
    return SpecWalkPosition.propertiesMap;
  }
  return schemaValueKeys.has(key) ? SpecWalkPosition.schema : SpecWalkPosition.other;
}

/** How each position places a child by its key; `opaque` is handled before the table is read. */
const childPositionRules: ReadonlyMap<SpecWalkPosition, (key: string) => SpecWalkPosition> =
  new Map([
    [
      SpecWalkPosition.root,
      (key: string): SpecWalkPosition =>
        key === 'components' ? SpecWalkPosition.components : SpecWalkPosition.other,
    ],
    [
      SpecWalkPosition.components,
      (key: string): SpecWalkPosition =>
        key === 'schemas' ? SpecWalkPosition.schemaMap : SpecWalkPosition.other,
    ],
    [SpecWalkPosition.schemaMap, (): SpecWalkPosition => SpecWalkPosition.schema],
    [SpecWalkPosition.propertiesMap, (): SpecWalkPosition => SpecWalkPosition.propertyValue],
    [SpecWalkPosition.schema, toSchemaChildPosition],
    [SpecWalkPosition.propertyValue, toSchemaChildPosition],
    [
      SpecWalkPosition.other,
      (key: string): SpecWalkPosition =>
        key === 'schema' ? SpecWalkPosition.schema : SpecWalkPosition.other,
    ],
  ]);

/**
 * Gives the position of an object's child from the object's own position and the child's key.
 *
 * @param position - the object's position.
 * @param key - the child's key.
 * @returns the child's position.
 */
function toChildPosition(position: SpecWalkPosition, key: string): SpecWalkPosition {
  const rule = childPositionRules.get(position);
  return rule === undefined || opaqueKeys.has(key) || key.startsWith('x-')
    ? SpecWalkPosition.opaque
    : rule(key);
}

/**
 * Records every `$ref` below a JSON node: for each reference, whether all its uses so far are object
 * properties, a `$ref` that is itself a direct value of an object schema's `properties` map.
 *
 * @param node - the node.
 * @param position - where the node sits.
 * @param uses - each reference and whether every use of it is a property; filled in place.
 * @remarks
 * A position the walk cannot place is `other`, never `propertyValue`: a use it misreads keeps the
 * component's declaration nullable (the form before round 5), so no position loses `null`.
 */
function collectReferenceUses(
  node: JsonValue,
  position: SpecWalkPosition,
  uses: Map<string, boolean>,
): void {
  if (!isJsonObject(node)) {
    return;
  }
  const reference = node.$ref;
  if (typeof reference === 'string') {
    const isPropertyUse = position === SpecWalkPosition.propertyValue;
    uses.set(reference, (uses.get(reference) ?? true) && isPropertyUse);
  }
  for (const [key, child] of Object.entries(node)) {
    collectChildUses(child, key, position, uses);
  }
}

/**
 * Records the `$ref`s below one child of an object, or below each item of a child list.
 *
 * @param child - the child.
 * @param key - its key.
 * @param position - the object's position.
 * @param uses - filled in place.
 */
function collectChildUses(
  child: JsonValue,
  key: string,
  position: SpecWalkPosition,
  uses: Map<string, boolean>,
): void {
  const childPosition = toChildPosition(position, key);
  if (!isJsonArray(child)) {
    collectReferenceUses(child, childPosition, uses);
    return;
  }
  const isSchemaList = isSchemaPosition(position) && schemaListKeys.has(key);
  const itemPosition = isSchemaList ? SpecWalkPosition.schema : toListItemPosition(childPosition);
  for (const item of child) {
    collectReferenceUses(item, itemPosition, uses);
  }
}

/**
 * Whether a position holds a schema.
 *
 * @param position - the position.
 * @returns `true` for a schema or a property's schema.
 */
function isSchemaPosition(position: SpecWalkPosition): boolean {
  return position === SpecWalkPosition.schema || position === SpecWalkPosition.propertyValue;
}

/**
 * Gives the position of an item of a list that is not a schema list.
 *
 * @param listPosition - the list's own position.
 * @returns `opaque` inside free data, else `other`.
 */
function toListItemPosition(listPosition: SpecWalkPosition): SpecWalkPosition {
  return listPosition === SpecWalkPosition.opaque
    ? SpecWalkPosition.opaque
    : SpecWalkPosition.other;
}

/**
 * Whether a reference names a component schema that is itself nullable.
 *
 * @param spec - the spec.
 * @param reference - the reference, as written.
 * @returns `true` for a nullable component schema.
 */
function isNullableComponent(spec: ISpecDocument, reference: string): boolean {
  if (!reference.startsWith(componentSchemaPrefix)) {
    return false;
  }
  const name = reference
    .slice(componentSchemaPrefix.length)
    .replaceAll('~1', '/')
    .replaceAll('~0', '~');
  const schema = spec.document.components?.schemas?.[name];
  return schema !== undefined && isNullableSchema(schema);
}

/**
 * Lists the nullable component schemas that are used only as object properties: each is declared
 * without `null`, and each of its property uses takes the `null` instead.
 *
 * @param spec - the spec.
 * @returns the references, as written; a lookup only, never iterated (P3).
 * @remarks
 * This is the one form the four pins show (AN, hypeman-ts, anthropic-sdk-python and hypeman-go;
 * typescript output observed 2, AN-M7 9). A nullable component with any other use (a response, a
 * request body, a union variant, an array item, an `allOf` part, a parameter) keeps its declaration
 * nullable and its property uses take no extra `null`: that is the form before parity round 5, kept
 * because no pin shows a mixed use (fix round 2, UNCONFIRMED).
 */
export function listPropertyOnlyNullableReferences(spec: ISpecDocument): ReadonlySet<string> {
  const uses = new Map<string, boolean>();
  const root: IJsonObject = spec.bundledDocument;
  collectReferenceUses(root, SpecWalkPosition.root, uses);
  return new Set(
    [...uses]
      .filter(
        ([reference, isPropertyOnly]) => isPropertyOnly && isNullableComponent(spec, reference),
      )
      .map(([reference]) => reference),
  );
}

/**
 * Makes a property that `$ref`s a nullable component used only as properties take the `null` its
 * model's declaration leaves out (`ModelDefinitionService.buildFields`).
 *
 * @param type - the property's type.
 * @param reference - the property's `$ref`, or `null` for a property that is no `$ref`.
 * @param propertyOnlyReferences - `listPropertyOnlyNullableReferences`'s result.
 * @returns the type, nullable when it names such a component's model.
 */
export function applyComponentNullability(
  type: TypeReference,
  reference: string | null,
  propertyOnlyReferences: ReadonlySet<string>,
): TypeReference {
  return type.kind === TypeReferenceKind.model &&
    reference !== null &&
    propertyOnlyReferences.has(reference)
    ? { ...type, isNullable: true }
    : type;
}
