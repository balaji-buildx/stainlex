import { describe, expect, it } from 'vitest';

import { keyOwnership } from '../constants/key-ownership.constant.js';
import { KeyPathService } from '../services/key-path.service.js';
import { stainlessConfigSchema } from './stainless-config.schema.js';

interface ISchemaNode {
  description?: string;
  properties?: Record<string, ISchemaNode>;
  additionalProperties?: boolean | ISchemaNode;
  items?: ISchemaNode;
  anyOf?: ISchemaNode[];
  $ref?: string;
  $defs?: Record<string, ISchemaNode>;
}

interface IWalkPosition {
  node: ISchemaNode;
  rest: readonly string[];
}

const keyPathService = new KeyPathService();
const stainlessExtensionPrefix = 'x-stainless-';
// The schema is `SchemaObject`, whose members are `any`; the walk needs them typed.
const root = stainlessConfigSchema as ISchemaNode;

/**
 * Follows a local `$ref` (`#/$defs/name`) to the node it names.
 *
 * @param node - a schema node, possibly a reference.
 * @returns the referenced node, or the node itself when it is not a reference.
 */
function followReference(node: ISchemaNode): ISchemaNode {
  const name = node.$ref?.split('/').at(-1);
  return (name === undefined ? undefined : root.$defs?.[name]) ?? node;
}

/**
 * Lists what `*` can lead to: the entries of a map, or every property of a mapping with fixed keys
 * (`targets.*.edition`).
 */
function listWildcardTargets(node: ISchemaNode): ISchemaNode[] {
  return typeof node.additionalProperties === 'object'
    ? [node.additionalProperties]
    : Object.values(node.properties ?? {});
}

/**
 * Lists what a name can lead to: the property it names, which a dotted key such as `bump.sh` may
 * span several tokens of, or else the map's entries (`$client`, `$shared`).
 */
function listNamedTargets(node: ISchemaNode, rest: readonly string[]): IWalkPosition[] {
  const properties = node.properties ?? {};
  const named = rest.flatMap((_, index) => {
    const property = properties[rest.slice(0, index + 1).join('.')];
    return property === undefined ? [] : [{ node: property, rest: rest.slice(index + 1) }];
  });
  if (named.length === 0 && typeof node.additionalProperties === 'object') {
    return [{ node: node.additionalProperties, rest: rest.slice(1) }];
  }
  return named;
}

/**
 * Lists the nodes one pattern token can lead to: `*` an entry, `[]` a list item, a name a property.
 * A union offers each of its alternatives.
 *
 * @param position - the node reached so far and the tokens left.
 * @returns each node the next token leads to, with the tokens left after it.
 */
function step({ node, rest }: IWalkPosition): IWalkPosition[] {
  const current = followReference(node);
  const [token = ''] = rest;
  let reached: IWalkPosition[] = [];
  if (token === '[]') {
    reached = current.items === undefined ? [] : [{ node: current.items, rest: rest.slice(1) }];
  } else if (token === '*') {
    reached = listWildcardTargets(current).map((entry) => ({ node: entry, rest: rest.slice(1) }));
  } else {
    reached = listNamedTargets(current, rest);
  }
  const alternatives = (current.anyOf ?? []).flatMap((alternative) =>
    step({ node: alternative, rest }),
  );
  return [...reached, ...alternatives];
}

/**
 * Resolves a key pattern to the schema node that types it.
 *
 * @param pattern - a key-ownership pattern.
 * @returns the node, or `null` when the schema does not type that key.
 */
function resolvePattern(pattern: string): ISchemaNode | null {
  let frontier: IWalkPosition[] = [{ node: root, rest: keyPathService.toPatternTokens(pattern) }];
  while (frontier.length > 0) {
    const finished = frontier.find(({ rest }) => rest.length === 0);
    if (finished !== undefined) {
      return followReference(finished.node);
    }
    frontier = frontier.flatMap(step);
  }
  return null;
}

/**
 * Reads a dotted path out of the raw schema.
 *
 * @param path - property names joined by dots.
 * @returns the value there, or `undefined`.
 */
function readPath(path: string): unknown {
  return path
    .split('.')
    .reduce<unknown>(
      (node, key) =>
        typeof node === 'object' && node !== null ? Reflect.get(node, key) : undefined,
      stainlessConfigSchema,
    );
}

describe('stainlessConfigSchema', () => {
  const documentedPatterns = keyOwnership
    .flatMap(({ keyPatterns }) => keyPatterns)
    .filter((pattern) => !pattern.includes(stainlessExtensionPrefix));

  it('every keyOwnership key outside x-stainless-* resolves to a schema node with a description', () => {
    const untyped = documentedPatterns.filter((pattern) => resolvePattern(pattern) === null);
    const undescribed = documentedPatterns.filter((pattern) => {
      // A list entry (`unspecified_endpoints[]`) is described by its list.
      const description = resolvePattern(pattern.replace(/\[\]$/, ''))?.description;
      return description === undefined || description === '';
    });

    expect({ untyped, undescribed }).toEqual({ untyped: [], undescribed: [] });
  });

  it('f2-acceptance-4: the schema offers read_env with a description under client_settings.opts.*', () => {
    const readEnvDescription = readPath(
      'properties.client_settings.properties.opts.additionalProperties.properties.read_env.description',
    );

    expect(readEnvDescription).toEqual(expect.stringMatching(/\S/));
  });

  it('never closes an object: documented mappings keep additionalProperties true', () => {
    expect(root.additionalProperties).toBe(true);
    expect(resolvePattern('client_settings')?.additionalProperties).toBe(true);
    expect(resolvePattern('targets')?.additionalProperties).toBe(true);
    expect(resolvePattern('targets.typescript')?.additionalProperties).toBe(true);
  });
});
