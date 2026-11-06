import type { IBenchmarkSpec } from './interfaces/i-benchmark-spec.js';
import type { IDerivedMethod } from './interfaces/i-derived-method.js';

/** Matches a `$ref` to a reusable part of the spec, capturing its kind and its encoded name. */
const componentRefPattern = /"\$ref":"#\/components\/([^/"]+)\/([^/"]+)/g;

/** Matches a JSON Pointer into a path, capturing the encoded path and, when present, the verb. */
const pathPointerPattern = /^\/paths\/([^/]+)(?:\/(get|post|put|patch|delete))?(?:\/|$)/;

/** Matches a JSON Pointer into a reusable part, capturing its kind and its encoded name. */
const componentPointerPattern = /^\/components\/([^/]+)\/([^/]+)/;

/**
 * Decodes one JSON Pointer segment.
 *
 * @param segment - the segment, with `~1` for `/` and `~0` for `~`.
 * @returns the key it stands for.
 */
function decodePointerSegment(segment: string): string {
  return segment.replace(/~1/g, '/').replace(/~0/g, '~');
}

/**
 * Lists the reusable parts a piece of the spec refers to directly.
 *
 * @param nodeJson - the JSON text of an operation or a reusable part.
 * @returns each part as `kind/encodedName`, in the order first met.
 */
function findComponentRefs(nodeJson: string): Set<string> {
  const refs = new Set<string>();
  for (const [, kind, name] of nodeJson.matchAll(componentRefPattern)) {
    refs.add(`${kind ?? ''}/${name ?? ''}`);
  }
  return refs;
}

/**
 * Indexes which reusable parts refer to each reusable part.
 *
 * @param spec - the benchmark spec.
 * @returns each part as `kind/encodedName`, with the parts that refer to it directly.
 */
function indexReferrers(spec: IBenchmarkSpec): Map<string, string[]> {
  const referrers = new Map<string, string[]>();
  for (const [kind, parts] of Object.entries(spec.components)) {
    for (const [name, part] of Object.entries(parts)) {
      const partId = `${kind}/${name.replace(/~/g, '~0').replace(/\//g, '~1')}`;
      for (const ref of findComponentRefs(JSON.stringify(part))) {
        referrers.set(ref, [...(referrers.get(ref) ?? []), partId]);
      }
    }
  }
  return referrers;
}

/**
 * Finds every reusable part that is, or reaches through `$ref`s, one of the flagged parts.
 *
 * @param spec - the benchmark spec.
 * @param flaggedParts - the flagged parts as `kind/encodedName`.
 * @returns the flagged parts and every part that refers to one of them, however indirectly.
 */
function findPartsReaching(spec: IBenchmarkSpec, flaggedParts: ReadonlySet<string>): Set<string> {
  const referrers = indexReferrers(spec);
  const reaching = new Set(flaggedParts);
  const pending = [...flaggedParts];
  for (let part = pending.pop(); part !== undefined; part = pending.pop()) {
    const newReferrers = (referrers.get(part) ?? []).filter((referrer) => !reaching.has(referrer));
    for (const referrer of newReferrers) {
      reaching.add(referrer);
      pending.push(referrer);
    }
  }
  return reaching;
}

/**
 * Lists the reusable parts a method's operation refers to directly, including those its path's own
 * `parameters` refer to, because every verb of the path inherits them.
 *
 * @param spec - the benchmark spec.
 * @param method - the method.
 * @returns each part as `kind/encodedName`.
 */
function findOperationRefs(spec: IBenchmarkSpec, method: IDerivedMethod): Set<string> {
  const pathItem = spec.paths[method.path];
  return new Set([
    ...findComponentRefs(JSON.stringify(pathItem?.[method.verb] ?? null)),
    ...findComponentRefs(JSON.stringify(pathItem?.parameters ?? null)),
  ]);
}

/**
 * Prunes the methods whose operations cannot be built: those a diagnostic points at, and those
 * whose request or response reaches, through `$ref`s, a reusable part a diagnostic points at (a
 * nested type of a shared model fails every method that returns the model).
 *
 * @remarks
 * A pointer into an operation (`/paths/<path>/<verb>/...`) prunes that one method. A pointer into a
 * path but not into one verb (`/paths/<path>` or `/paths/<path>/parameters/...`) points at something
 * every verb of the path shares, so it prunes every method of the path.
 *
 * @param spec - the benchmark spec.
 * @param methods - the methods to prune from.
 * @param unwritablePointers - the spec JSON Pointers the `Unsupported/NotYetWritten` diagnostics
 *   point at.
 * @returns the methods that remain, in their order.
 */
export function pruneUnwritableMethods(
  spec: IBenchmarkSpec,
  methods: readonly IDerivedMethod[],
  unwritablePointers: readonly string[],
): IDerivedMethod[] {
  const flaggedParts = new Set<string>();
  const flaggedOperations = new Set<string>();
  for (const pointer of unwritablePointers) {
    const [, kind, name] = componentPointerPattern.exec(pointer) ?? [];
    if (kind !== undefined && name !== undefined) {
      flaggedParts.add(`${kind}/${name}`);
    }
    const [, encodedPath, verb] = pathPointerPattern.exec(pointer) ?? [];
    if (encodedPath !== undefined) {
      flaggedOperations.add(`${verb ?? '*'} ${decodePointerSegment(encodedPath)}`);
    }
  }
  const reaching = findPartsReaching(spec, flaggedParts);
  return methods.filter((method) => {
    const isPointedAt =
      flaggedOperations.has(`${method.verb} ${method.path}`) ||
      flaggedOperations.has(`* ${method.path}`);
    return !isPointedAt && ![...findOperationRefs(spec, method)].some((ref) => reaching.has(ref));
  });
}
