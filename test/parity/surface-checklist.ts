import { SurfaceChecklistItem } from './enums/surface-checklist-item.enum.js';
import { SurfaceDifferenceAspect } from './enums/surface-difference-aspect.enum.js';
import { SurfaceDifferenceClass } from './enums/surface-difference-class.enum.js';
import { SurfaceMemberKind } from './enums/surface-member-kind.enum.js';
import { SurfaceSymbolKind } from './enums/surface-symbol-kind.enum.js';
import type { IClassifiedSurfaceDifference } from './interfaces/i-classified-surface-difference.js';
import type { ISdkSurface } from './interfaces/i-sdk-surface.js';
import type { ISurfaceChecklistRow } from './interfaces/i-surface-checklist-row.js';
import type { ISurfaceExport } from './interfaces/i-surface-export.js';
import type { ISurfaceResourceMethod } from './interfaces/i-surface-resource-method.js';
import { compareOrdinal } from './surface-type-text.ts';

/** The member an auto-paging class is iterated through with `for await`. */
const asyncIteratorMember = '[Symbol.asyncIterator]';

/** The page methods acceptance 3 names. */
const pageMethods: readonly string[] = ['hasNextPage', 'getNextPage'];

/** The raw-response methods acceptance 3 names. */
const rawResponseMethods: readonly string[] = ['asResponse', 'withResponse'];

/** The name the per-call options parameter has in the published Stainless SDK shape. */
const requestOptionsParameter = 'options';

/**
 * Finds an export by its path, or else by its declared name, as a type text names it.
 *
 * @param surface - the surface.
 * @param name - a path or a declared name; type arguments are ignored.
 * @returns the export, if any.
 */
function findExport(surface: ISdkSurface, name: string): ISurfaceExport | undefined {
  const head = name.split('<')[0] ?? name;
  return (
    surface.exports.find((entry) => entry.path === head) ??
    surface.exports.find((entry) => entry.declaredName === head)
  );
}

/**
 * Says whether a named declaration has all the given members.
 *
 * @param surface - the surface.
 * @param name - the declaration's path or name.
 * @param memberNames - the members.
 * @returns `true` when it exists and has every one.
 */
function hasMembers(surface: ISdkSurface, name: string, memberNames: readonly string[]): boolean {
  const declaration = findExport(surface, name);
  return (
    declaration !== undefined &&
    memberNames.every((memberName) =>
      declaration.members.some((member) => member.name === memberName),
    )
  );
}

/**
 * Lists the resource methods the generated SDK may lack: those whose `resourceMethod` difference is
 * classed config input or phase 2 (hand-written methods, the completions resource).
 *
 * @param differences - the classified diff.
 * @returns their paths.
 */
function listExcusedMethods(
  differences: readonly IClassifiedSurfaceDifference[],
): ReadonlySet<string> {
  return new Set(
    differences
      .filter(
        ({ aspect, differenceClass }) =>
          aspect === SurfaceDifferenceAspect.resourceMethod &&
          differenceClass !== null &&
          differenceClass !== SurfaceDifferenceClass.fix,
      )
      .map(({ symbol }) => symbol),
  );
}

/**
 * Lists the resource methods the reference meets a test on and the generated SDK does not: a
 * generated counterpart that fails it, or none at all unless the missing method is classed out of
 * fix ({@link listExcusedMethods}), so a deleted method cannot pass by being absent.
 *
 * @param reference - the reference SDK's surface.
 * @param generated - the generated SDK's surface.
 * @param excused - the methods the generated SDK may lack.
 * @param meets - the test, given a surface and one of its methods.
 * @returns the paths that fall short, a missing one marked `(missing)`.
 */
function listMethodShortfalls(
  reference: ISdkSurface,
  generated: ISdkSurface,
  excused: ReadonlySet<string>,
  meets: (surface: ISdkSurface, method: ISurfaceResourceMethod) => boolean,
): string[] {
  return reference.resourceMethods
    .filter((method) => meets(reference, method))
    .flatMap((method) => {
      const counterpart = generated.resourceMethods.find((entry) => entry.path === method.path);
      if (counterpart === undefined) {
        return excused.has(method.path) ? [] : [`${method.path} (missing)`];
      }
      return meets(generated, counterpart) ? [] : [method.path];
    });
}

/**
 * Builds a row from its shortfalls.
 *
 * @param item - the row.
 * @param checked - what was checked.
 * @param shortfalls - each shortfall by name.
 * @returns the row; it holds when nothing falls short.
 */
function toRow(
  item: SurfaceChecklistItem,
  checked: string,
  shortfalls: readonly string[],
): ISurfaceChecklistRow {
  const outcome = shortfalls.length === 0 ? 'none fall short' : `short: ${shortfalls.join(', ')}`;
  return { item, holds: shortfalls.length === 0, detail: `${checked}; ${outcome}.` };
}

/**
 * Lists what keeps a surface's default export from being a client class taking one options object
 * with `apiKey`.
 *
 * @param surface - the surface.
 * @returns the problems; none for a conforming client.
 */
function listClientProblems(surface: ISdkSurface): string[] {
  const client = surface.exports.find((entry) => entry.path === 'default');
  if (client === undefined) {
    return ['no default export'];
  }
  const isClassValue = client.kinds.includes(SurfaceSymbolKind.class) && !client.isTypeOnly;
  const optionsType = readOptionsType(client);
  let optionsProblems: string[] = [];
  if (optionsType === undefined) {
    optionsProblems = ['the constructor does not take one options object'];
  } else if (!hasMembers(surface, optionsType, ['apiKey'])) {
    optionsProblems = ['the options have no apiKey'];
  }
  return [...(isClassValue ? [] : ['the default export is not a class value']), ...optionsProblems];
}

/**
 * Reads the type of a client's one options argument: its constructor must have one signature, with
 * one parameter.
 *
 * @param client - the client's export.
 * @returns the options type's text, or `undefined` when the constructor takes no single argument.
 */
function readOptionsType(client: ISurfaceExport): string | undefined {
  const constructors = client.members.find(
    (member) => member.kind === SurfaceMemberKind.constructor,
  )?.signatures;
  const parameters = constructors?.length === 1 ? constructors[0]?.parameters : undefined;
  return parameters?.length === 1 ? parameters[0]?.type.text : undefined;
}

/**
 * Lists a surface's root-level error classes: value classes whose bases reach `Error`.
 *
 * @param surface - the surface.
 * @returns their names, sorted.
 */
function listErrorClasses(surface: ISdkSurface): string[] {
  const reachesError = (name: string, seen: ReadonlySet<string>): boolean => {
    const head = name.split('<')[0] ?? name;
    if (head === 'Error') {
      return true;
    }
    const declaration = findExport(surface, head);
    return (
      declaration !== undefined &&
      !seen.has(head) &&
      declaration.bases.some((base) => reachesError(base, new Set([...seen, head])))
    );
  };
  return surface.exports
    .filter((entry) => !entry.path.includes('.') && entry.path !== 'default' && !entry.isTypeOnly)
    .filter((entry) => entry.kinds.includes(SurfaceSymbolKind.class))
    .filter((entry) => entry.bases.some((base) => reachesError(base, new Set([entry.path]))))
    .map((entry) => entry.path)
    .sort(compareOrdinal);
}

/**
 * Says whether a method auto-pages: a signature returns a class iterated with `for await`.
 *
 * @param surface - the surface.
 * @param method - the method.
 * @returns `true` when it pages.
 */
function isPaged(surface: ISdkSurface, method: ISurfaceResourceMethod): boolean {
  return method.signatures.some((signature) =>
    hasMembers(surface, signature.returnType.text, [asyncIteratorMember]),
  );
}

/**
 * Checks the layout row: a `src/` file on one side only falls short unless its difference is
 * classed a config input or phase 2.
 *
 * @param differences - the classified diff.
 * @returns the row.
 */
function checkLayout(differences: readonly IClassifiedSurfaceDifference[]): ISurfaceChecklistRow {
  const shortfalls = differences
    .filter((difference) => difference.aspect === SurfaceDifferenceAspect.file)
    .filter(
      (difference) =>
        difference.differenceClass === SurfaceDifferenceClass.fix ||
        difference.differenceClass === null,
    )
    .map((difference) => difference.symbol);
  return toRow(
    SurfaceChecklistItem.layout,
    'src/ files present on one side only, unless classed config input or phase 2',
    shortfalls,
  );
}

/**
 * Checks the error class row: both SDKs export the same root-level error classes.
 *
 * @param reference - the reference SDK's surface.
 * @param generated - the generated SDK's surface.
 * @returns the row.
 */
function checkErrorClasses(reference: ISdkSurface, generated: ISdkSurface): ISurfaceChecklistRow {
  const referenceErrors = listErrorClasses(reference);
  const generatedErrors = listErrorClasses(generated);
  return toRow(
    SurfaceChecklistItem.errorClasses,
    `the root-level error classes (${String(referenceErrors.length)} in the reference)`,
    [
      ...referenceErrors
        .filter((name) => !generatedErrors.includes(name))
        .map((name) => `missing ${name}`),
      ...generatedErrors
        .filter((name) => !referenceErrors.includes(name))
        .map((name) => `extra ${name}`),
    ],
  );
}

/**
 * Checks the six rows of F21 acceptance 3 against the reference. Each row holds when the generated
 * SDK meets it wherever the reference does.
 *
 * @remarks
 * The client row checks the shape only: `apiKey` read from `<PREFIX>_API_KEY` is behaviour, which a
 * wire case covers. The layout row reads the classified file rows: a file difference classed as
 * a fix, or unclassified, falls short.
 *
 * @param reference - the reference SDK's surface.
 * @param generated - the generated SDK's surface.
 * @param differences - the classified diff.
 * @returns the six rows, in checklist order.
 */
export function checkStructuralChecklist(
  reference: ISdkSurface,
  generated: ISdkSurface,
  differences: readonly IClassifiedSurfaceDifference[],
): ISurfaceChecklistRow[] {
  const hasPageClass = (surface: ISdkSurface): boolean =>
    surface.exports.some((entry) => hasMembers(surface, entry.path, pageMethods));
  const excused = listExcusedMethods(differences);
  return [
    checkLayout(differences),
    toRow(
      SurfaceChecklistItem.client,
      'the default export is a class value whose constructor takes one options object with apiKey',
      listClientProblems(reference).length === 0 ? listClientProblems(generated) : [],
    ),
    checkErrorClasses(reference, generated),
    toRow(
      SurfaceChecklistItem.paging,
      'methods returning a class iterated with for await, and a page class with hasNextPage() and getNextPage()',
      [
        ...listMethodShortfalls(reference, generated, excused, isPaged),
        ...(hasPageClass(reference) && !hasPageClass(generated) ? ['no page class'] : []),
      ],
    ),
    toRow(
      SurfaceChecklistItem.rawResponse,
      'methods whose every return class has asResponse() and withResponse()',
      listMethodShortfalls(reference, generated, excused, (surface, method) =>
        method.signatures.every((signature) =>
          hasMembers(surface, signature.returnType.text, rawResponseMethods),
        ),
      ),
    ),
    toRow(
      SurfaceChecklistItem.requestOptions,
      `methods whose every signature ends in an optional ${requestOptionsParameter} argument`,
      listMethodShortfalls(reference, generated, excused, (_surface, method) =>
        method.signatures.every((signature) => {
          const last = signature.parameters.at(-1);
          return last?.name === requestOptionsParameter && last.isOptional;
        }),
      ),
    ),
  ];
}
