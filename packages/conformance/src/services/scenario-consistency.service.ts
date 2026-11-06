import { isJsonObject } from '@stainlex/config';

import { CallMode } from '../enums/call-mode.enum.js';
import {
  resolveNodePosition,
  toNodePointer,
} from '../constants/scenario-node-position.constant.js';
import { matcherPatternFlags } from '../constants/scenario-patterns.constant.js';
import { partMatcherFields } from '../constants/part-matcher-fields.constant.js';
import { ScenarioInvalidException } from '../exceptions/scenario-invalid.exception.js';
import type { IMatcherSite } from '../interfaces/i-matcher-site.js';
import type { IScenarioCall } from '../interfaces/i-scenario-call.js';
import type { IScenarioExpectation } from '../interfaces/i-scenario-expectation.js';
import type { IScenarioOutcome } from '../interfaces/i-scenario-outcome.js';
import type { IScenarioSource } from '../interfaces/i-scenario-source.js';

/** The matcher maps of an expected request. */
const requestMatcherParts = ['headers', 'query'] as const;
/** The two request indices of a gap. */
const gapEnds = ['from', 'to'] as const;

/**
 * The scenario checks that span more than one node, run after the schema has passed: an expectation
 * must agree with the calls it describes and with its own request list.
 *
 * @remarks
 * Each refusal is a {@link ScenarioInvalidException} at the node it is about. The checks are:
 * - one outcome per call;
 * - `runs` exactly for a `concurrent` call, with `concurrency` entries, and never inside a run;
 * - `response` only for a `withResponse` call, and never inside a run;
 * - every `sameAs` (request headers and query, expected response headers) and every gap end below
 *   the number of expected requests;
 * - every `pattern` compiles with {@link matcherPatternFlags}, multipart part matchers included;
 * - no two file arguments of the calls share a `name`, because each is written to
 *   `runs/<key>/files/<name>` (checked by {@link ScenarioConsistencyService.assertUniqueFileNames}).
 */
export class ScenarioConsistencyService {
  /**
   * Checks one expectation: the scenario's own, or a divergence's.
   *
   * @param source - the parsed scenario file, to locate a refusal.
   * @param calls - the scenario's calls.
   * @param expectation - the expectation to check.
   * @param segments - the expectation's node, such as `['expect']`.
   * @throws ScenarioInvalidException at the first node, in the order above, that breaks a rule.
   */
  assertExpectation(
    source: IScenarioSource,
    calls: readonly IScenarioCall[],
    expectation: IScenarioExpectation,
    segments: readonly string[],
  ): void {
    const { outcomes } = expectation;
    if (outcomes.length !== calls.length) {
      const outcomesSegments = [...segments, 'outcomes'];
      const reason = `${toNodePointer(outcomesSegments)} has ${outcomes.length} entries for ${calls.length} calls`;
      this.refuse(source, outcomesSegments, reason);
    }
    outcomes.forEach((outcome, callIndex) => {
      const outcomeSegments = [...segments, 'outcomes', String(callIndex)];
      this.assertOutcomeShape(source, calls[callIndex]?.mode, outcome, outcomeSegments);
      (outcome.runs ?? []).forEach((run, runIndex) => {
        this.assertOutcomeShape(source, null, run, [...outcomeSegments, 'runs', String(runIndex)]);
      });
      this.assertRunCount(source, calls[callIndex], outcome, outcomeSegments);
    });
    for (const site of this.listMatcherSites(expectation, segments)) {
      this.assertMatcher(source, site, expectation.requests.length);
    }
    (expectation.gaps ?? []).forEach((gap, gapIndex) => {
      for (const end of gapEnds) {
        const endSegments = [...segments, 'gaps', String(gapIndex), end];
        this.assertIndexInBounds(source, gap[end], endSegments, expectation.requests.length);
      }
    });
  }

  /**
   * Refuses a file argument whose `name` an earlier one already uses.
   *
   * @remarks
   * Every file argument is written to `runs/<key>/files/<name>` before the driver starts, so two with
   * one name would be written to one file at once and leave its bytes undefined (P3).
   *
   * @param source - the parsed scenario file, to locate a refusal.
   * @param calls - the scenario's calls, already valid against the schema.
   * @throws ScenarioInvalidException at the second use's `name`, naming the first.
   */
  assertUniqueFileNames(source: IScenarioSource, calls: readonly IScenarioCall[]): void {
    const pointerByName = new Map<string, string>();
    calls.forEach((call, callIndex) => {
      for (const [argumentName, value] of Object.entries(call.args ?? {})) {
        const file = isJsonObject(value) ? value.$file : undefined;
        const name = isJsonObject(file) ? file.name : undefined;
        if (typeof name !== 'string') {
          continue;
        }
        const segments = ['calls', String(callIndex), 'args', argumentName, '$file', 'name'];
        const earlierPointer = pointerByName.get(name);
        if (earlierPointer !== undefined) {
          const reason = `${toNodePointer(segments)} '${name}' is also ${earlierPointer}`;
          this.refuse(source, segments, reason);
        }
        pointerByName.set(name, toNodePointer(segments));
      }
    });
  }

  /**
   * `runs` only for a `concurrent` call and `response` only for a `withResponse` call.
   *
   * @param mode - the call's mode, or `null` for a run, which allows neither.
   */
  private assertOutcomeShape(
    source: IScenarioSource,
    mode: CallMode | null | undefined,
    outcome: IScenarioOutcome,
    segments: readonly string[],
  ): void {
    const pointer = toNodePointer(segments);
    if (mode !== CallMode.concurrent && outcome.runs !== undefined) {
      this.refuse(source, [...segments, 'runs'], `${pointer}/runs is only for a concurrent call`);
    }
    if (mode !== CallMode.withResponse && outcome.response !== undefined) {
      const reason = `${pointer}/response is only for a withResponse call`;
      this.refuse(source, [...segments, 'response'], reason);
    }
  }

  /** A `concurrent` call's outcome has exactly `concurrency` runs. */
  private assertRunCount(
    source: IScenarioSource,
    call: IScenarioCall | undefined,
    outcome: IScenarioOutcome,
    segments: readonly string[],
  ): void {
    if (call?.mode === CallMode.concurrent && outcome.runs?.length !== call.concurrency) {
      const reason = `${toNodePointer(segments)} needs ${String(call.concurrency)} runs for a concurrent call`;
      this.refuse(source, segments, reason);
    }
  }

  /** Every value matcher of an expectation, with its node, in source order of the expectation. */
  private listMatcherSites(
    expectation: IScenarioExpectation,
    segments: readonly string[],
  ): IMatcherSite[] {
    const requestSites = expectation.requests.flatMap((request, requestIndex) =>
      requestMatcherParts.flatMap((part) =>
        Object.entries(request[part] ?? {}).map(([name, matcher]) => ({
          segments: [...segments, 'requests', String(requestIndex), part, name],
          matcher,
        })),
      ),
    );
    const partSites = expectation.requests.flatMap((request, requestIndex) =>
      (request.body?.multipart ?? []).flatMap((part, partIndex) =>
        partMatcherFields.flatMap((field) => {
          const matcher = part[field];
          const partSegments = ['requests', String(requestIndex), 'body', 'multipart'];
          return matcher === undefined
            ? []
            : [{ segments: [...segments, ...partSegments, String(partIndex), field], matcher }];
        }),
      ),
    );
    const responseSites = expectation.outcomes.flatMap((outcome, outcomeIndex) =>
      Object.entries(outcome.response?.headers ?? {}).map(([name, matcher]) => ({
        segments: [...segments, 'outcomes', String(outcomeIndex), 'response', 'headers', name],
        matcher,
      })),
    );
    return [...requestSites, ...partSites, ...responseSites];
  }

  /** A matcher's `sameAs` names an expected request, and its `pattern` compiles. */
  private assertMatcher(source: IScenarioSource, site: IMatcherSite, requestCount: number): void {
    const { matcher, segments } = site;
    this.assertIndexInBounds(source, matcher.sameAs, [...segments, 'sameAs'], requestCount);
    if (matcher.pattern === undefined) {
      return;
    }
    try {
      new RegExp(matcher.pattern, matcherPatternFlags);
    } catch {
      const patternSegments = [...segments, 'pattern'];
      const reason = `${toNodePointer(patternSegments)} is not a valid regular expression`;
      this.refuse(source, patternSegments, reason);
    }
  }

  /** Refuses a request index at or past the number of expected requests. */
  private assertIndexInBounds(
    source: IScenarioSource,
    requestIndex: number | undefined,
    segments: readonly string[],
    requestCount: number,
  ): void {
    if (requestIndex !== undefined && requestIndex >= requestCount) {
      const reason = `${toNodePointer(segments)} ${requestIndex} is not below the ${requestCount} expected requests`;
      this.refuse(source, segments, reason);
    }
  }

  /** Throws at the node `segments` names, or its nearest present ancestor. */
  private refuse(source: IScenarioSource, segments: readonly string[], reason: string): never {
    throw new ScenarioInvalidException(resolveNodePosition(source, segments), reason);
  }
}
