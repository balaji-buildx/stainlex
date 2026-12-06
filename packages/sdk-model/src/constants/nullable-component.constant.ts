import { type IJsonObject, isJsonArray, isJsonObject, type JsonValue } from '@stainlex/config';
import type { ISpecDocument } from '@stainlex/openapi';

import { TypeReferenceKind } from '../enums/type-reference-kind.enum.js';
import type { TypeReference } from '../interfaces/i-type-reference.js';
import { isNullableSchema } from './null-schema.constant.js';

/** The prefix of a reference to a component schema, the only references a model is declared from. */
const componentSchemaPrefix = '#/components/schemas/';

/**
 * Records every `$ref` below a JSON node: for each reference, whether all its uses so far are object
 * properties (a `$ref` sitting at `…/properties/<name>`).
 *
 * @param node - the node.
 * @param parentKeys - the last two keys on the way to the node, outermost first.
 * @param uses - each reference and whether every use of it is a property; filled in place.
 */
function collectReferenceUses(
  node: JsonValue,
  parentKeys: readonly string[],
  uses: Map<string, boolean>,
): void {
  if (isJsonArray(node)) {
    node.forEach((child, index) => {
      collectReferenceUses(child, [parentKeys.at(-1) ?? '', String(index)], uses);
    });
    return;
  }
  if (!isJsonObject(node)) {
    return;
  }
  const reference = node.$ref;
  if (typeof reference === 'string') {
    const isPropertyUse = parentKeys[0] === 'properties';
    uses.set(reference, (uses.get(reference) ?? true) && isPropertyUse);
  }
  for (const [key, child] of Object.entries(node)) {
    collectReferenceUses(child, [parentKeys.at(-1) ?? '', key], uses);
  }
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
  collectReferenceUses(root, [], uses);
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
