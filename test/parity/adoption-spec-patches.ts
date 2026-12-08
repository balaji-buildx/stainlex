import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { type Document, isMap, isScalar, isSeq, parseDocument, type YAMLMap } from 'yaml';

import { AdoptionPatchTarget } from './enums/adoption-patch-target.enum.js';
import type { IAdoptionAnchors } from './interfaces/i-adoption-anchors.js';
import type { IAdoptionInputs } from './interfaces/i-adoption-inputs.js';
import type { IBoundOperation } from './interfaces/i-bound-operation.js';
import type { ICustomCodeSource } from './interfaces/i-custom-code-source.js';
import type { ISpecPatchVariant } from './interfaces/i-spec-patch-variant.js';
import { repositoryRoot } from './parity-run-support.js';

/** The ten committed synthetic spec patches (task 641), applied in file-name order. */
export const specPatchDirectory = join(repositoryRoot, 'test/fixtures/adoption/spec-patches');

/** The HTTP methods an OpenAPI path item holds, as config endpoints spell them. */
const httpMethods = ['get', 'post', 'put', 'patch', 'delete'];

/**
 * Lists the synthetic spec patch files, sorted.
 *
 * @returns their names.
 */
export function listSpecPatchFiles(): string[] {
  return readdirSync(specPatchDirectory)
    .filter((name) => name.endsWith('.yml'))
    .sort();
}

/**
 * Applies the first `count` synthetic spec patches to a spec and config, cumulatively: regeneration
 * `count` builds from what this returns.
 *
 * @param inputs - the pinned spec and config.
 * @param count - how many patches, from 0 (the pinned inputs, unchanged) to 10.
 * @param variants - the fixture's own versions of shared patches, each read in place of the file it
 *   replaces (none by default).
 * @returns the patched texts; the pinned texts themselves when `count` is 0.
 * @throws Error when an anchor or a patch's shape is missing, or a variant names no shared patch.
 */
export function applySpecPatches(
  inputs: IAdoptionInputs,
  count: number,
  variants: readonly ISpecPatchVariant[] = [],
): IAdoptionInputs {
  const sharedFiles = listSpecPatchFiles();
  const unmatched = variants.find(({ replacedFile }) => !sharedFiles.includes(replacedFile));
  if (unmatched !== undefined) {
    throw new Error(`the spec patch variant ${unmatched.variantFile} replaces no shared patch`);
  }
  if (count === 0) {
    return inputs;
  }
  const spec = parseDocument(inputs.specText);
  const config = parseDocument(inputs.configText);
  const anchors = resolveAnchors(spec, config);
  for (const shared of sharedFiles.slice(0, count)) {
    const file =
      variants.find(({ replacedFile }) => replacedFile === shared)?.variantFile ?? shared;
    const patch = parseDocument(readFileSync(join(specPatchDirectory, file), 'utf8'));
    const edits = patch.get('edits');
    if (!isSeq(edits)) {
      throw new Error(`${file} has no edits`);
    }
    for (const edit of edits.items) {
      applyEdit(requireMap(edit, file), anchors, file, spec);
    }
  }
  return { specText: spec.toString(), configText: config.toString() };
}

/**
 * Reads the two texts the custom overlay's generated-line edits find in the generated tree: the
 * anchor property's one-line description and the anchor operation's path.
 *
 * @param inputs - the pinned spec and config.
 * @returns both texts.
 */
export function readOverlayAnchors(
  inputs: IAdoptionInputs,
): Pick<ICustomCodeSource, 'anchorDescription' | 'anchorOperationPath'> {
  const anchors = resolveAnchors(parseDocument(inputs.specText), parseDocument(inputs.configText));
  return {
    anchorDescription: readOneLineDescription(anchors.property) ?? '',
    anchorOperationPath: anchors.operationPath,
  };
}

/**
 * Applies one edit: a merge into its target, or a text appended to one of its keys.
 *
 * @param edit - the edit's map.
 * @param anchors - the resolved anchors.
 * @param file - the patch file, for errors.
 * @param spec - the spec document, which creates every new node.
 */
function applyEdit(edit: YAMLMap, anchors: IAdoptionAnchors, file: string, spec: Document): void {
  const target = selectTarget(anchors, String(edit.get('target')));
  const merge = edit.get('merge');
  if (isMap(merge)) {
    mergeInto(target, merge, spec);
    return;
  }
  const append = edit.get('append');
  if (!isMap(append)) {
    throw new Error(`${file}: an edit needs merge or append`);
  }
  const key = String(append.get('key'));
  const text = String(append.get('text'));
  const current = target.get(key);
  target.set(
    key,
    typeof current === 'string' && current !== '' ? `${current.trimEnd()} ${text}` : text,
  );
}

/**
 * Picks an edit's target node.
 *
 * @param anchors - the resolved anchors.
 * @param name - the target's name, an `AdoptionPatchTarget` value.
 * @returns the node.
 * @throws Error for a name no target has.
 */
function selectTarget(anchors: IAdoptionAnchors, name: string): YAMLMap {
  const targets = new Map<string, YAMLMap>([
    [AdoptionPatchTarget.specRoot, anchors.specRoot],
    [AdoptionPatchTarget.anchorOperation, anchors.operation],
    [AdoptionPatchTarget.configAnchorResource, anchors.resource],
    [AdoptionPatchTarget.anchorRequestSchema, anchors.requestSchema],
    [AdoptionPatchTarget.anchorResponseSchema, anchors.responseSchema],
    [AdoptionPatchTarget.anchorProperty, anchors.property],
    [AdoptionPatchTarget.firstStringEnum, anchors.stringEnum],
  ]);
  const target = targets.get(name);
  if (target === undefined) {
    throw new Error(`no patch target ${name}`);
  }
  return target;
}

/**
 * Merges a patch map into a target: maps merge key by key, sequences are appended to, and anything
 * else is set.
 *
 * @param target - the node edited.
 * @param source - the patch's map.
 * @param owner - the document that creates the new nodes.
 */
function mergeInto(target: YAMLMap, source: YAMLMap, owner: Document): void {
  for (const { key, value } of source.items) {
    mergeEntry(target, isScalar(key) ? String(key.value) : String(key), value, owner);
  }
}

/**
 * Merges one patch entry into a target: a map into a map, a sequence appended to a sequence, and
 * anything else set.
 *
 * @param target - the node edited.
 * @param name - the entry's key.
 * @param value - the entry's value in the patch.
 * @param owner - the document that creates the new nodes.
 */
function mergeEntry(target: YAMLMap, name: string, value: unknown, owner: Document): void {
  const existing = target.get(name, true);
  if (isMap(existing) && isMap(value)) {
    mergeInto(existing, value, owner);
    return;
  }
  if (isSeq(existing) && isSeq(value)) {
    value.items.forEach((item) => existing.add(owner.createNode(toPlain(item))));
    return;
  }
  target.set(name, owner.createNode(toPlain(value)));
}

/**
 * Turns a patch node into plain data, so another document can create it.
 *
 * @param node - the node.
 * @returns its JSON form.
 */
function toPlain(node: unknown): unknown {
  return isMap(node) || isSeq(node) || isScalar(node) ? node.toJSON() : node;
}

/**
 * Finds every anchor in the spec and config.
 *
 * @param spec - the spec document.
 * @param config - the config document.
 * @returns the anchors.
 * @throws Error when one is missing: the fixture cannot take the ten patches.
 */
function resolveAnchors(spec: Document, config: Document): IAdoptionAnchors {
  const specRoot = requireMap(spec.contents, 'the spec');
  const bound = listBoundOperations(specRoot, requireMap(config.get('resources'), 'resources'));
  const [first] = bound;
  if (first === undefined) {
    throw new Error('the config binds no operation of the spec');
  }
  const requestSchema = findFirst(bound, ({ operation }) =>
    resolveSchema(
      specRoot,
      operation.getIn(['requestBody', 'content', 'application/json', 'schema'], true),
    ),
  );
  const responseSchema = findFirst(bound, ({ operation }) =>
    findDescribedSchema(specRoot, operation),
  );
  return {
    specRoot,
    operation: first.operation,
    operationPath: first.path,
    resource: first.resource,
    requestSchema: requireMap(requestSchema, 'a bound JSON request body schema'),
    responseSchema: requireMap(
      responseSchema,
      'a bound JSON response schema with a described property',
    ),
    property: requireMap(
      responseSchema === null ? null : findDescribedProperty(responseSchema),
      'a described property',
    ),
    stringEnum: requireMap(
      findStringEnum(specRoot.getIn(['components', 'schemas'], true)),
      'a string enum',
    ),
  };
}

/**
 * Lists the spec operations the config's top-level resources bind, in config order.
 *
 * @param specRoot - the spec's root.
 * @param resources - the config's `resources`.
 * @returns each bound operation with its resource.
 */
function listBoundOperations(specRoot: YAMLMap, resources: YAMLMap): IBoundOperation[] {
  return resources.items.flatMap(({ value: resource }) => {
    const methods = isMap(resource) ? resource.get('methods', true) : null;
    if (!isMap(resource) || !isMap(methods)) {
      return [];
    }
    return methods.items.flatMap(({ value: method }) => {
      const bound = resolveBoundOperation(specRoot, resource, method);
      return bound === null ? [] : [bound];
    });
  });
}

/**
 * Resolves the spec operation a config method binds: `<verb> <path>`, or a map whose `endpoint` is.
 *
 * @param specRoot - the spec's root.
 * @param resource - the config resource the method is in.
 * @param method - the config method's value.
 * @returns the bound operation, or `null` when the spec has none at that endpoint.
 */
function resolveBoundOperation(
  specRoot: YAMLMap,
  resource: YAMLMap,
  method: unknown,
): IBoundOperation | null {
  const endpoint: unknown = isMap(method)
    ? method.get('endpoint')
    : isScalar(method)
      ? method.value
      : null;
  const [verb = '', path = ''] = String(endpoint).split(' ');
  const operation = httpMethods.includes(verb) ? specRoot.getIn(['paths', path, verb], true) : null;
  return isMap(operation) ? { operation, resource, path } : null;
}

/**
 * Finds the first success response's JSON schema that holds a property described on one line.
 *
 * @param specRoot - the spec's root.
 * @param operation - the operation.
 * @returns the schema, or `null`.
 */
function findDescribedSchema(specRoot: YAMLMap, operation: YAMLMap): YAMLMap | null {
  const responses = operation.get('responses', true);
  if (!isMap(responses)) {
    return null;
  }
  const success = responses.items.find(({ key }) =>
    /^2\d\d$/u.test(String(isScalar(key) ? key.value : key)),
  );
  const schema = isMap(success?.value)
    ? resolveSchema(specRoot, success.value.getIn(['content', 'application/json', 'schema'], true))
    : null;
  return schema !== null && findDescribedProperty(schema) !== null ? schema : null;
}

/**
 * Finds a schema's first property whose description is one line.
 *
 * @param schema - the schema.
 * @returns the property, or `null`.
 */
function findDescribedProperty(schema: YAMLMap): YAMLMap | null {
  const properties = schema.get('properties', true);
  if (!isMap(properties)) {
    return null;
  }
  const described = properties.items.find(
    ({ value }) => isMap(value) && readOneLineDescription(value) !== null,
  );
  return isMap(described?.value) ? described.value : null;
}

/**
 * Reads a node's description when it is one non-empty line.
 *
 * @param node - the node.
 * @returns the description, or `null`.
 */
function readOneLineDescription(node: YAMLMap): string | null {
  const description = node.get('description');
  return typeof description === 'string' &&
    description.trim() !== '' &&
    !description.trim().includes('\n')
    ? description.trim()
    : null;
}

/**
 * Resolves a schema node that is a `#/components/schemas/<name>` reference to a map with properties.
 *
 * @param specRoot - the spec's root.
 * @param schema - the schema node.
 * @returns the component schema, or `null` when the node is no such reference.
 */
function resolveSchema(specRoot: YAMLMap, schema: unknown): YAMLMap | null {
  const reference = isMap(schema) ? schema.get('$ref') : null;
  if (typeof reference !== 'string' || !reference.startsWith('#/components/schemas/')) {
    return null;
  }
  const resolved = specRoot.getIn(
    ['components', 'schemas', reference.slice('#/components/schemas/'.length)],
    true,
  );
  return isMap(resolved) && isMap(resolved.get('properties', true)) ? resolved : null;
}

/**
 * Finds the first map, depth first, whose `enum` lists only strings.
 *
 * @param node - where to start.
 * @returns the map, or `null`.
 */
function findStringEnum(node: unknown): YAMLMap | null {
  if (isSeq(node)) {
    return findFirst(node.items, (item) => findStringEnum(item));
  }
  if (!isMap(node)) {
    return null;
  }
  const values = node.get('enum', true);
  if (
    isSeq(values) &&
    values.items.length > 0 &&
    values.items.every((item) => isScalar(item) && typeof item.value === 'string')
  ) {
    return node;
  }
  return findFirst(node.items, ({ value }) => findStringEnum(value));
}

/**
 * Returns the first non-null result of a search over items, in order.
 *
 * @param items - the items.
 * @param search - the search.
 * @returns the first result, or `null`.
 */
function findFirst<T, R>(items: readonly T[], search: (item: T) => R | null): R | null {
  for (const item of items) {
    const found = search(item);
    if (found !== null) {
      return found;
    }
  }
  return null;
}

/**
 * Narrows a node to a map.
 *
 * @param node - the node.
 * @param what - what it should be, for the error.
 * @returns the map.
 * @throws Error when it is not one.
 */
function requireMap(node: unknown, what: string): YAMLMap {
  if (!isMap(node)) {
    throw new Error(`the fixture has no ${what}, so the adoption patches cannot apply`);
  }
  return node;
}
