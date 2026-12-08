import { DiagnosticCollector, diagnosticCatalogue } from '@stainlex/diagnostics';
import { describe, expect, it } from 'vitest';

import { AstMergeVerdict } from '../enums/ast-merge-verdict.enum.js';
import { createAstMergeService, file, StubGrammar } from './ast-merge-stub.spec-support.js';

/** One generated 3-way case, as the scope's lines of the stub language. */
interface IFuzzCase {
  readonly base: readonly string[];
  readonly ours: readonly string[];
  readonly theirs: readonly string[];
}

/** A resolved case that broke the oracle, with the reason. */
interface IFuzzViolation {
  readonly fuzzCase: IFuzzCase;
  readonly merged: string;
  readonly reason: string;
}

/** Where the generated lines live, and what they are drawn from. */
interface IFuzzMode {
  readonly name: string;
  /** The fixed seed (P3: the same cases on every run). */
  readonly seed: number;
  /** How many cases one run generates: about a second of merging. */
  readonly caseCount: number;
  /** The lines a base scope is drawn from. */
  readonly pool: readonly string[];
  /** The lines only ours adds: custom code. */
  readonly ourAdditions: readonly string[];
  /** The lines only theirs adds: new generated code. */
  readonly theirAdditions: readonly string[];
  /** Turns the scope's lines into a file. */
  readonly toText: (lines: readonly string[]) => string;
  /** Reads the scope's lines back from a merged file. */
  readonly toLines: (merged: string) => string[];
}

/**
 * Splits a merged file into its non-empty, trimmed lines.
 *
 * @param merged - the merged text.
 * @returns the lines.
 */
function readLines(merged: string): string[] {
  return merged
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '');
}

/** The fuzz modes: the file's own scope, and a class body. */
const fuzzModes: readonly IFuzzMode[] = [
  {
    name: 'file scope',
    seed: 12345,
    caseCount: 10_000,
    pool: ['import a', 'import b', 'import c', 'run s', 'run t', 'fn p 1', 'fn q 1', 'fn r 1'],
    ourAdditions: ['fn custom 1', 'import z', 'run u'],
    theirAdditions: ['fn gen 1', 'import y', 'run v'],
    toText: (lines) => file(...lines),
    toLines: readLines,
  },
  {
    name: 'class body',
    seed: 67890,
    caseCount: 10_000,
    pool: ['run s', 'run t', 'fn p 1', 'fn q 1', 'fn r 1'],
    ourAdditions: ['fn custom 1', 'run u'],
    theirAdditions: ['fn gen 1', 'run v'],
    toText: (lines) => file('class W {', ...lines.map((line) => `  ${line}`), '}'),
    toLines: (merged) => readLines(merged).slice(1, -1),
  },
];

/**
 * A deterministic pseudo-random source (mulberry32), so the fuzz is reproducible.
 *
 * @param seed - the starting state.
 * @returns a function giving an integer in `[0, bound)`.
 */
function createRandom(seed: number): (bound: number) => number {
  let state = seed;
  return (bound) => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) % bound;
  };
}

/**
 * Applies one random edit in place: move a line, delete one, add one, or edit one.
 *
 * @param edited - the lines, changed in place.
 * @param additions - the lines this side may add.
 * @param random - the random source.
 */
function applyEdit(
  edited: string[],
  additions: readonly string[],
  random: (bound: number) => number,
): void {
  const kind = random(4);
  const at = random(edited.length);
  const line = edited[at] ?? '';
  const added = additions[random(additions.length)] ?? '';
  if (kind < 2 && edited.length > 1) {
    edited.splice(at, 1);
    if (kind === 0) {
      edited.splice(random(edited.length + 1), 0, line);
    }
  } else if (kind === 2 && !edited.includes(added)) {
    edited.splice(random(edited.length + 1), 0, added);
  } else if (kind === 3) {
    edited[at] = line.startsWith('run') ? `${line} x` : line.replace(/^(fn \S+) \d+$/u, '$1 9');
  }
}

/**
 * Applies one to three random edits.
 *
 * @param lines - the base lines.
 * @param additions - the lines this side may add.
 * @param random - the random source.
 * @returns the edited lines.
 */
function mutate(
  lines: readonly string[],
  additions: readonly string[],
  random: (bound: number) => number,
): string[] {
  const edited = [...lines];
  for (let edit = 1 + random(3); edit > 0; edit -= 1) {
    applyEdit(edited, additions, random);
  }
  return edited;
}

/**
 * Generates one case.
 *
 * @param mode - what the lines are drawn from.
 * @param random - the random source.
 * @returns the three versions.
 */
function generateCase(mode: IFuzzMode, random: (bound: number) => number): IFuzzCase {
  const drawn = Array.from(
    { length: 3 + random(4) },
    () => mode.pool[random(mode.pool.length)] ?? '',
  );
  const base = drawn.filter((line, index) => drawn.indexOf(line) === index);
  return {
    base,
    ours: mutate(base, mode.ourAdditions, random),
    theirs: mutate(base, mode.theirAdditions, random),
  };
}

/**
 * Names a line the way the merge matches it: a statement by its whole text, a declaration by kind
 * and name (so an edit keeps its identity).
 *
 * @param line - the line.
 * @returns its identity.
 */
function identify(line: string): string {
  return line.startsWith('run') ? line : line.split(' ').slice(0, 2).join(' ');
}

/**
 * Tells whether a pair's order matters for one side and was lost: the pair is not two imports,
 * both lines are in the result, the side changed their relative order against the base (or added
 * one of them), and the result does not keep the side's order. Imports among themselves are a set;
 * every other pair counts, a statement against a line and a declaration against a declaration alike
 * (560-C1: a declaration added below a shared one must stay below it).
 *
 * @param baseIds - the base's line identities.
 * @param sideIds - the side's line identities.
 * @param resultIds - the result's line identities.
 * @param pair - the two identities, both in the side.
 * @returns whether the side's order of the pair was lost.
 */
function isOrderLost(
  baseIds: readonly string[],
  sideIds: readonly string[],
  resultIds: readonly string[],
  pair: readonly [string, string],
): boolean {
  const [first, second] = pair;
  const isRelevant =
    first !== second &&
    !(first.startsWith('import') && second.startsWith('import')) &&
    resultIds.includes(first) &&
    resultIds.includes(second);
  const sideOrder = sideIds.indexOf(first) < sideIds.indexOf(second);
  const isInBase = baseIds.includes(first) && baseIds.includes(second);
  const baseOrder = isInBase ? baseIds.indexOf(first) < baseIds.indexOf(second) : null;
  const resultOrder = resultIds.indexOf(first) < resultIds.indexOf(second);
  return isRelevant && baseOrder !== sideOrder && resultOrder !== sideOrder;
}

/**
 * Checks the oracle for one side over every pair of its lines.
 *
 * @param fuzzCase - the case.
 * @param side - the side's lines.
 * @param result - the merged lines.
 * @returns the first pair whose order was lost; or `null`.
 */
function findLostOrder(
  fuzzCase: IFuzzCase,
  side: readonly string[],
  result: readonly string[],
): string | null {
  const baseIds = fuzzCase.base.map(identify);
  const sideIds = side.map(identify);
  const resultIds = result.map(identify);
  const pairs = sideIds.flatMap((first) =>
    sideIds.map((second): [string, string] => [first, second]),
  );
  const lost = pairs.find((pair) => isOrderLost(baseIds, sideIds, resultIds, pair));
  return lost === undefined ? null : lost.join(' / ');
}

/**
 * Checks a resolved case against the oracle: no custom line lost, and no side's order of a pair of
 * lines lost (two imports excepted).
 *
 * @param mode - the mode, which reads the scope's lines back.
 * @param fuzzCase - the case.
 * @param merged - the merged text.
 * @returns the violation; or `null`.
 */
function checkResolved(
  mode: IFuzzMode,
  fuzzCase: IFuzzCase,
  merged: string,
): IFuzzViolation | null {
  const result = mode.toLines(merged);
  const resultIds = result.map(identify);
  const lostCustom = fuzzCase.ours
    .filter((line) => mode.ourAdditions.includes(line))
    .find((line) => !resultIds.includes(identify(line)));
  const lostOrder =
    findLostOrder(fuzzCase, fuzzCase.ours, result) ??
    findLostOrder(fuzzCase, fuzzCase.theirs, result);
  const reason = lostCustom === undefined ? lostOrder : `custom line lost: ${lostCustom}`;
  return reason === null ? null : { fuzzCase, merged, reason };
}

describe('AstMergeService: fuzz (fixed seeds)', () => {
  it.each(fuzzModes)(
    "never resolves a $name case that loses custom code or a side's order of two lines",
    (mode) => {
      const random = createRandom(mode.seed);
      const service = createAstMergeService();
      const grammar = new StubGrammar();
      const violations: IFuzzViolation[] = [];
      let resolvedCount = 0;
      for (let index = 0; index < mode.caseCount; index += 1) {
        const fuzzCase = generateCase(mode, random);
        const outcome = service.merge(
          grammar,
          {
            path: 'fuzz.stub',
            target: 'stub',
            base: mode.toText(fuzzCase.base),
            ours: mode.toText(fuzzCase.ours),
            theirs: mode.toText(fuzzCase.theirs),
          },
          new DiagnosticCollector(diagnosticCatalogue),
        );
        if (outcome.verdict === AstMergeVerdict.resolved && outcome.merged !== null) {
          resolvedCount += 1;
          const violation = checkResolved(mode, fuzzCase, outcome.merged);
          violations.push(...(violation === null ? [] : [violation]));
        }
      }
      expect(violations).toEqual([]);
      expect(resolvedCount).toBeGreaterThan(mode.caseCount / 5);
    },
  );
});
