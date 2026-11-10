import { SurfaceDifferenceAspect } from './enums/surface-difference-aspect.enum.js';
import type { IKeyedPair } from './interfaces/i-keyed-pair.js';
import type { ISdkSurface } from './interfaces/i-sdk-surface.js';
import type { ISurfaceDeclaration } from './interfaces/i-surface-declaration.js';
import type { ISurfaceDifference } from './interfaces/i-surface-difference.js';
import type { ISurfaceExport } from './interfaces/i-surface-export.js';
import type { ISurfaceMember } from './interfaces/i-surface-member.js';
import type { ISurfaceParameter } from './interfaces/i-surface-parameter.js';
import type { ISurfaceResourceMethod } from './interfaces/i-surface-resource-method.js';
import type { ISurfaceSignature } from './interfaces/i-surface-signature.js';
import type { ISurfaceType } from './interfaces/i-surface-type.js';
import { compareOrdinal } from './surface-type-text.ts';

/**
 * Renders a type from its normalised fields. A top-level `undefined` is left out where the slot is
 * optional, since a question token already admits it.
 *
 * @param type - the type.
 * @param isOptional - whether its slot (member or parameter) is optional.
 * @returns the text, with `| null` and `| undefined` appended from the flags.
 */
function renderType(type: ISurfaceType, isOptional: boolean): string {
  const nullable = type.isNullable ? ' | null' : '';
  const undefinable = type.isUndefinable && !isOptional ? ' | undefined' : '';
  return `${type.text}${nullable}${undefinable}`;
}

/**
 * Renders a parameter without its name: a TypeScript caller passes arguments by position, so a
 * parameter's name is not surface.
 *
 * @param parameter - the parameter.
 * @returns `...`, `?` and the type.
 */
function renderParameter(parameter: ISurfaceParameter): string {
  const rest = parameter.isRest ? '...' : '';
  const optional = parameter.isOptional ? '?' : '';
  return `${rest}${optional}${renderType(parameter.type, parameter.isOptional)}`;
}

/**
 * Renders a list of signatures, overloads in order.
 *
 * @param signatures - the signatures.
 * @returns one `(params) => return` per signature, joined by `; `.
 */
function renderSignatures(signatures: readonly ISurfaceSignature[]): string {
  return signatures
    .map((signature) => {
      const parameters = signature.parameters.map(renderParameter).join(', ');
      return `(${parameters}) => ${renderType(signature.returnType, false)}`;
    })
    .join('; ');
}

/**
 * Renders what a member is: its kind with its static, protected and readonly flags.
 *
 * @param member - the member.
 * @returns for example `protected method` or `static readonly property`.
 */
function renderMemberKind(member: ISurfaceMember): string {
  const visibility = member.isProtected ? 'protected ' : '';
  const scope = member.isStatic ? 'static ' : '';
  const mutability = member.isReadonly ? 'readonly ' : '';
  return `${visibility}${scope}${mutability}${member.kind}`;
}

/**
 * Renders which of `null` and `undefined` a member's type admits beyond its optionality.
 *
 * @param member - the member.
 * @returns `null`, `undefined`, both, or `neither`.
 */
function renderNullability(member: ISurfaceMember): string {
  const admitted = [
    ...(member.type?.isNullable === true ? ['null'] : []),
    ...(member.type?.isUndefinable === true && !member.isOptional ? ['undefined'] : []),
  ];
  return admitted.length === 0 ? 'neither' : admitted.join(' | ');
}

/**
 * Renders an optional type, for a declaration's alias or variable type.
 *
 * @param type - the type, or `null`.
 * @returns the rendering, or `null`.
 */
function renderOptionalType(type: ISurfaceType | null): string | null {
  return type === null ? null : renderType(type, false);
}

/**
 * Pairs two keyed lists, in sorted key order.
 *
 * @param references - the reference side's entries.
 * @param generateds - the generated side's entries.
 * @param keyOf - gives an entry's key.
 * @returns each key with its entry on each side (`undefined` where absent).
 */
function pairByKey<T>(
  references: readonly T[],
  generateds: readonly T[],
  keyOf: (entry: T) => string,
): Array<IKeyedPair<T>> {
  const referenceByKey = new Map(references.map((entry) => [keyOf(entry), entry]));
  const generatedByKey = new Map(generateds.map((entry) => [keyOf(entry), entry]));
  const keys = [...new Set([...referenceByKey.keys(), ...generatedByKey.keys()])];
  return keys.sort(compareOrdinal).map((key) => ({
    key,
    reference: referenceByKey.get(key),
    generated: generatedByKey.get(key),
  }));
}

/**
 * Gives a declaration's identity: its module and declared name. Two export paths that reach the
 * same declaration on both sides compare the same pair, so its rows are written once.
 *
 * @param declaration - the declaration.
 * @returns the key.
 */
function identify(declaration: ISurfaceDeclaration): string {
  return `${declaration.declaredIn ?? ''}:${declaration.declaredName}`;
}

/**
 * Collects the rows of one diff.
 */
class DifferenceCollector {
  /** The rows found so far. */
  readonly rows: ISurfaceDifference[] = [];

  /** The module the rows being compared belong to. */
  module: string | null = null;

  /** The declaration pairs already compared, by their identities. */
  private readonly comparedPairs = new Set<string>();

  /**
   * Adds a row when the two values differ.
   *
   * @param symbol - what is compared.
   * @param aspect - which aspect.
   * @param reference - the reference value, or `null` when absent.
   * @param generated - the generated value, or `null` when absent.
   */
  compare(
    symbol: string,
    aspect: SurfaceDifferenceAspect,
    reference: string | null,
    generated: string | null,
  ): void {
    if (reference !== generated) {
      this.rows.push({ symbol, aspect, reference, generated, module: this.module });
    }
  }

  /**
   * Compares two exports found at the same path: whether each is type-only, then, once per pair of
   * declarations, the declarations themselves.
   *
   * @param path - the export path.
   * @param reference - the reference's export.
   * @param generated - the generated export.
   */
  compareExports(path: string, reference: ISurfaceExport, generated: ISurfaceExport): void {
    this.module = reference.declaredIn;
    const renderExportKind = (entry: ISurfaceExport): string =>
      entry.isTypeOnly ? 'type' : 'value';
    this.compare(
      path,
      SurfaceDifferenceAspect.typeOnly,
      renderExportKind(reference),
      renderExportKind(generated),
    );
    const pair = `${identify(reference)}|${identify(generated)}`;
    if (!this.comparedPairs.has(pair)) {
      this.comparedPairs.add(pair);
      this.compareDeclarations(path, reference, generated);
    }
  }

  /**
   * Compares two declarations' kinds, bases, type, signatures and members.
   *
   * @param path - the first export path that reaches them.
   * @param reference - the reference's declaration.
   * @param generated - the generated declaration.
   */
  private compareDeclarations(
    path: string,
    reference: ISurfaceDeclaration,
    generated: ISurfaceDeclaration,
  ): void {
    const { kinds, bases, type, signatures } = SurfaceDifferenceAspect;
    this.compare(path, kinds, reference.kinds.join(' '), generated.kinds.join(' '));
    this.compare(path, bases, reference.bases.join(', '), generated.bases.join(', '));
    this.compare(
      path,
      type,
      renderOptionalType(reference.type),
      renderOptionalType(generated.type),
    );
    this.compare(
      path,
      signatures,
      renderSignatures(reference.signatures),
      renderSignatures(generated.signatures),
    );
    const keyOf = (member: ISurfaceMember): string =>
      member.isStatic ? `static ${member.name}` : member.name;
    for (const { key, reference: left, generated: right } of pairByKey(
      reference.members,
      generated.members,
      keyOf,
    )) {
      this.compareMember(`${path}#${key}`, left, right);
    }
  }

  /**
   * Compares one member, which may be absent on either side.
   *
   * @param symbol - the member's symbol (`path#name`).
   * @param reference - the reference's member, if any.
   * @param generated - the generated member, if any.
   */
  private compareMember(
    symbol: string,
    reference: ISurfaceMember | undefined,
    generated: ISurfaceMember | undefined,
  ): void {
    const aspects = SurfaceDifferenceAspect;
    if (reference === undefined || generated === undefined) {
      const render = (member: ISurfaceMember | undefined): string | null =>
        member === undefined ? null : renderMemberKind(member);
      this.compare(symbol, aspects.member, render(reference), render(generated));
      return;
    }
    const left = reference;
    const right = generated;
    this.compare(symbol, aspects.memberKind, renderMemberKind(left), renderMemberKind(right));
    this.compare(symbol, aspects.memberOptional, String(left.isOptional), String(right.isOptional));
    this.compare(symbol, aspects.memberNullable, renderNullability(left), renderNullability(right));
    this.compare(symbol, aspects.memberType, left.type?.text ?? null, right.type?.text ?? null);
    this.compare(
      symbol,
      aspects.memberSignatures,
      renderSignatures(left.signatures),
      renderSignatures(right.signatures),
    );
  }
}

/**
 * Compares the client's resource methods.
 *
 * @param collector - receives the rows.
 * @param reference - the reference SDK's surface.
 * @param generated - the generated SDK's surface.
 */
function compareResourceMethods(
  collector: DifferenceCollector,
  reference: ISdkSurface,
  generated: ISdkSurface,
): void {
  collector.module = null;
  const render = (signatures: readonly ISurfaceSignature[] | undefined): string | null =>
    signatures === undefined ? null : renderSignatures(signatures);
  const keyOf = (method: ISurfaceResourceMethod): string => method.path;
  for (const { key: path, reference: left, generated: right } of pairByKey(
    reference.resourceMethods,
    generated.resourceMethods,
    keyOf,
  )) {
    const isShared = left !== undefined && right !== undefined;
    collector.compare(
      path,
      isShared
        ? SurfaceDifferenceAspect.resourceSignatures
        : SurfaceDifferenceAspect.resourceMethod,
      render(left?.signatures),
      render(right?.signatures),
    );
  }
}

/**
 * Compares the export paths: a path on one side only is one row; a path on both compares its
 * exports.
 *
 * @param collector - receives the rows.
 * @param reference - the reference SDK's surface.
 * @param generated - the generated SDK's surface.
 */
function compareExportPaths(
  collector: DifferenceCollector,
  reference: ISdkSurface,
  generated: ISdkSurface,
): void {
  const render = (entry: ISurfaceExport | undefined): string | null =>
    entry === undefined ? null : entry.kinds.join(' ');
  const pairs = pairByKey(reference.exports, generated.exports, (entry) => entry.path);
  for (const { key: path, reference: left, generated: right } of pairs) {
    if (left === undefined || right === undefined) {
      collector.module = left?.declaredIn ?? right?.declaredIn ?? null;
      collector.compare(path, SurfaceDifferenceAspect.export, render(left), render(right));
    } else {
      collector.compareExports(path, left, right);
    }
  }
}

/**
 * Diffs two public surfaces (output parity check 2): files, export paths, each shared declaration's
 * kinds, bases, type, signatures and members, and the client's resource methods. Values are compared
 * as renderings of the normalised model, never as printed source (task 221, review focus 2).
 *
 * @remarks
 * A declaration reached by several paths is compared once, under the first path; every path is still
 * checked for presence and for being type-only.
 *
 * @param reference - the reference SDK's surface.
 * @param generated - the generated SDK's surface.
 * @returns the rows, sorted by symbol, then aspect.
 */
export function diffSurfaces(reference: ISdkSurface, generated: ISdkSurface): ISurfaceDifference[] {
  const collector = new DifferenceCollector();
  for (const { key: file, reference: left, generated: right } of pairByKey(
    reference.files,
    generated.files,
    (file) => file,
  )) {
    collector.module = file;
    collector.compare(file, SurfaceDifferenceAspect.file, left ?? null, right ?? null);
  }
  compareExportPaths(collector, reference, generated);
  compareResourceMethods(collector, reference, generated);
  return collector.rows.sort((left, right) => {
    const bySymbol = compareOrdinal(left.symbol, right.symbol);
    return bySymbol === 0 ? compareOrdinal(left.aspect, right.aspect) : bySymbol;
  });
}
