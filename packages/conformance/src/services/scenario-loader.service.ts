import { existsSync } from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';
import { basename, join, relative } from 'node:path';

import { toPosixPath } from '@stainlex/config';
import {
  type IParsedYaml,
  type ISourcePosition,
  type YamlSourceService,
  YamlSyntaxException,
} from '@stainlex/source-positions';
import type { Ajv, ErrorObject, ValidateFunction } from 'ajv';

import { repositoryDirectory } from '../constants/conformance-paths.constant.js';
import { CallMode } from '../enums/call-mode.enum.js';
import { ContractRow } from '../enums/contract-row.enum.js';
import { ScenarioInvalidException } from '../exceptions/scenario-invalid.exception.js';
import type { ILoadedScenario } from '../interfaces/i-loaded-scenario.js';
import type { IScenario } from '../interfaces/i-scenario.js';
import type { IScenarioCall } from '../interfaces/i-scenario-call.js';
import type { IScenarioExpectation } from '../interfaces/i-scenario-expectation.js';
import type { IScenarioOutcome } from '../interfaces/i-scenario-outcome.js';
import type { IScenarioSource } from '../interfaces/i-scenario-source.js';
import { scenarioSchema } from '../schemas/scenario.schema.js';

/** A scenario's file name is its id: lower-case words joined by single hyphens. */
const scenarioIdPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const scenarioExtension = '.yml';
const fixtureConfigName = 'stainless.yml';
/** Each contract row by its folder name, which is its value. */
const contractRowByFolder = new Map<string, ContractRow>(
  Object.values(ContractRow).map((row) => [row, row]),
);
/** The matcher maps of an expected request whose `sameAs` indices are checked. */
const matcherParts = ['headers', 'query'] as const;
/** The two request indices of a gap. */
const gapEnds = ['from', 'to'] as const;

/**
 * Reads every scenario under a scenarios root, and refuses the first that cannot be run as written.
 *
 * @remarks
 * Each refusal is a {@link ScenarioInvalidException} at `<path>:<line>:<column>`, the path relative
 * to the repository. In order, a file must:
 * 1. sit at `<row>/<id>.yml`, with `<row>` a {@link ContractRow} and `<id>` kebab-case;
 * 2. be one well-formed YAML document with no repeated key;
 * 3. match {@link scenarioSchema};
 * 4. agree with itself: one outcome per call, `runs` exactly for a `concurrent` call with
 *    `concurrency` entries, `response` only for `withResponse`, and every `sameAs` and gap index
 *    below the number of expected requests. Each divergence's expectation is checked the same way;
 * 5. name a fixture whose `stainless.yml` exists;
 * 6. have an id no earlier scenario has.
 *
 * The files are read in parallel and checked in path order, so the same tree always reports the same
 * first fault (P3).
 */
export class ScenarioLoaderService {
  private readonly validateScenario: ValidateFunction<IScenario>;

  /**
   * @param yamlSourceService - parses each file with the position of every node.
   * @param ajv - the package's Ajv instance; the schema is compiled once, here.
   */
  constructor(
    private readonly yamlSourceService: YamlSourceService,
    ajv: Ajv,
  ) {
    this.validateScenario = ajv.compile<IScenario>(scenarioSchema);
  }

  /**
   * Loads every `*.yml` under `scenariosRoot`.
   *
   * @param scenariosRoot - the directory holding one folder per contract row.
   * @param fixturesRoot - the directory holding one folder per fixture.
   * @returns the scenarios, sorted by their repository-relative POSIX path (P3).
   * @throws ScenarioInvalidException for the first file, in path order, that breaks a rule, or for
   *   the second of two files with one id.
   */
  async loadAll(scenariosRoot: string, fixturesRoot: string): Promise<ILoadedScenario[]> {
    const relativePaths = await this.listScenarioFiles(scenariosRoot);
    const filePaths = relativePaths.map((relativePath) => join(scenariosRoot, relativePath));
    const contents = await Promise.all(filePaths.map((filePath) => readFile(filePath)));
    const loaded = relativePaths.map((relativePath, fileIndex) =>
      this.loadOne(
        relativePath.split('/'),
        this.toRepositoryPath(filePaths[fileIndex] ?? relativePath),
        contents[fileIndex] ?? new Uint8Array(),
        fixturesRoot,
      ),
    );
    this.assertUniqueIds(loaded);
    return loaded;
  }

  /**
   * Every `*.yml` file under the root, as `/`-separated paths relative to it, in plain code-unit
   * order (never locale order), which is also the repository-relative order (P3).
   */
  private async listScenarioFiles(scenariosRoot: string): Promise<string[]> {
    const entries = await readdir(scenariosRoot, { recursive: true, withFileTypes: true });
    return entries
      .filter((entry) => entry.isFile() && entry.name.endsWith(scenarioExtension))
      .map((entry) => toPosixPath(relative(scenariosRoot, join(entry.parentPath, entry.name))))
      .toSorted();
  }

  /**
   * Places, parses, validates and cross-checks one file.
   *
   * @param segments - the file's path below the scenarios root, one entry per folder or file name.
   * @param path - the file's repository-relative POSIX path.
   * @param rawBytes - the file as read.
   * @param fixturesRoot - the directory holding one folder per fixture.
   */
  private loadOne(
    segments: readonly string[],
    path: string,
    rawBytes: Uint8Array,
    fixturesRoot: string,
  ): ILoadedScenario {
    const [rowFolder = '', fileName = '', ...deeper] = segments;
    const id = basename(fileName, scenarioExtension);
    const row = contractRowByFolder.get(rowFolder);
    const fileStart: ISourcePosition = { file: path, line: 1, column: 1 };
    if (deeper.length > 0 || fileName === '') {
      throw new ScenarioInvalidException(fileStart, 'a scenario lives at <row>/<id>.yml');
    }
    if (row === undefined) {
      throw new ScenarioInvalidException(fileStart, `'${rowFolder}' is not a contract row`);
    }
    if (!scenarioIdPattern.test(id)) {
      throw new ScenarioInvalidException(fileStart, `'${id}' is not a kebab-case scenario id`);
    }
    const source = this.parse(path, rawBytes);
    const scenario = this.validate(source);
    this.assertConsistent(source, scenario, fixturesRoot);
    return { row, id, path, scenario };
  }

  /** The cross-checks after the schema: every expectation against the calls, then the fixture. */
  private assertConsistent(
    source: IScenarioSource,
    scenario: IScenario,
    fixturesRoot: string,
  ): void {
    this.assertExpectation(source, scenario.calls, scenario.expect, ['expect']);
    scenario.divergences.forEach((divergence, divergenceIndex) => {
      const expectSegments = ['divergences', String(divergenceIndex), 'expect'];
      this.assertExpectation(source, scenario.calls, divergence.expect, expectSegments);
    });
    if (!existsSync(join(fixturesRoot, scenario.fixture, fixtureConfigName))) {
      this.refuse(
        source,
        ['fixture'],
        `the fixture '${scenario.fixture}' has no fixtures/${scenario.fixture}/${fixtureConfigName}`,
      );
    }
  }

  /** Parses the file, refusing a syntax error or a repeated key at its own position. */
  private parse(path: string, rawBytes: Uint8Array): IScenarioSource {
    let parsed: IParsedYaml;
    try {
      parsed = this.yamlSourceService.parse(path, rawBytes);
    } catch (error) {
      if (error instanceof YamlSyntaxException) {
        throw new ScenarioInvalidException(error.position, error.reason);
      }
      throw error;
    }
    const [repeated] = parsed.duplicateKeys;
    if (repeated !== undefined) {
      throw new ScenarioInvalidException(
        repeated.position,
        `the key ${this.toPointer(repeated.segments)} is repeated`,
      );
    }
    return { path, parsed };
  }

  /** Checks the data against the schema, refusing the first violation at its node. */
  private validate(source: IScenarioSource): IScenario {
    const { data } = source.parsed;
    if (this.validateScenario(data)) {
      return data;
    }
    const [firstError] = this.validateScenario.errors ?? [];
    if (firstError === undefined) {
      return this.refuse(source, [], '/ is not a scenario');
    }
    const segments = firstError.instancePath
      .split('/')
      .slice(1)
      .map((segment) => segment.replaceAll('~1', '/').replaceAll('~0', '~'));
    const unknownKey: unknown = firstError.params.additionalProperty;
    if (typeof unknownKey === 'string') {
      const keySegments = [...segments, unknownKey];
      return this.refuse(source, keySegments, `${this.toPointer(keySegments)} is not a known key`);
    }
    return this.refuse(source, segments, this.describe(firstError));
  }

  /** One schema violation as `<instance path> <what is wrong>`. */
  private describe(error: ErrorObject): string {
    const reason = error.keyword === 'false schema' ? 'is not allowed here' : error.message;
    return `${error.instancePath === '' ? '/' : error.instancePath} ${reason ?? 'is not valid'}`;
  }

  /** The cross-checks of one expectation against the scenario's calls. */
  private assertExpectation(
    source: IScenarioSource,
    calls: readonly IScenarioCall[],
    expectation: IScenarioExpectation,
    segments: readonly string[],
  ): void {
    const { outcomes } = expectation;
    if (outcomes.length !== calls.length) {
      const outcomesSegments = [...segments, 'outcomes'];
      this.refuse(
        source,
        outcomesSegments,
        `${this.toPointer(outcomesSegments)} has ${outcomes.length} entries for ${calls.length} calls`,
      );
    }
    calls.forEach((call, callIndex) => {
      const outcomeSegments = [...segments, 'outcomes', String(callIndex)];
      const outcome = outcomes[callIndex] ?? {};
      this.assertOutcomeShape(source, call, outcome, outcomeSegments);
      (outcome.runs ?? []).forEach((run, runIndex) => {
        this.assertRunShape(source, run, [...outcomeSegments, 'runs', String(runIndex)]);
      });
    });
    this.assertRequestIndices(source, expectation, segments);
    this.assertResponseIndices(source, expectation, segments);
  }

  /** `runs` exactly for a `concurrent` call, with `concurrency` entries; `response` only for `withResponse`. */
  private assertOutcomeShape(
    source: IScenarioSource,
    call: IScenarioCall,
    outcome: IScenarioOutcome,
    segments: readonly string[],
  ): void {
    const pointer = this.toPointer(segments);
    const isConcurrent = call.mode === CallMode.concurrent;
    const runCount = outcome.runs?.length;
    if (isConcurrent && runCount !== call.concurrency) {
      const reason = `${pointer} needs ${String(call.concurrency)} runs for a concurrent call`;
      this.refuse(source, segments, reason);
    }
    if (!isConcurrent && runCount !== undefined) {
      this.refuse(source, [...segments, 'runs'], `${pointer}/runs is only for a concurrent call`);
    }
    if (call.mode !== CallMode.withResponse && outcome.response !== undefined) {
      const reason = `${pointer}/response is only for a withResponse call`;
      this.refuse(source, [...segments, 'response'], reason);
    }
  }

  /** A run is one copy of a concurrent call, so it has neither `runs` nor `response`. */
  private assertRunShape(
    source: IScenarioSource,
    run: IScenarioOutcome,
    segments: readonly string[],
  ): void {
    const pointer = this.toPointer(segments);
    if (run.runs !== undefined) {
      this.refuse(source, [...segments, 'runs'], `${pointer}/runs is only for a concurrent call`);
    }
    if (run.response !== undefined) {
      const reason = `${pointer}/response is only for a withResponse call`;
      this.refuse(source, [...segments, 'response'], reason);
    }
  }

  /** Every `sameAs` and every gap end must name an expected request. */
  private assertRequestIndices(
    source: IScenarioSource,
    expectation: IScenarioExpectation,
    segments: readonly string[],
  ): void {
    const requestCount = expectation.requests.length;
    expectation.requests.forEach((request, requestIndex) => {
      for (const part of matcherParts) {
        for (const [name, matcher] of Object.entries(request[part] ?? {})) {
          const sameAsSegments = [
            ...segments,
            'requests',
            String(requestIndex),
            part,
            name,
            'sameAs',
          ];
          this.assertIndexInBounds(source, matcher.sameAs, sameAsSegments, requestCount);
        }
      }
    });
    (expectation.gaps ?? []).forEach((gap, gapIndex) => {
      for (const end of gapEnds) {
        const endSegments = [...segments, 'gaps', String(gapIndex), end];
        this.assertIndexInBounds(source, gap[end], endSegments, requestCount);
      }
    });
  }

  /** Every `sameAs` on an expected response header must name an expected request. */
  private assertResponseIndices(
    source: IScenarioSource,
    expectation: IScenarioExpectation,
    segments: readonly string[],
  ): void {
    const requestCount = expectation.requests.length;
    expectation.outcomes.forEach((outcome, outcomeIndex) => {
      for (const [name, matcher] of Object.entries(outcome.response?.headers ?? {})) {
        const outcomeSegments = [...segments, 'outcomes', String(outcomeIndex)];
        const sameAsSegments = [...outcomeSegments, 'response', 'headers', name, 'sameAs'];
        this.assertIndexInBounds(source, matcher.sameAs, sameAsSegments, requestCount);
      }
    });
  }

  /** Refuses a request index at or past the number of expected requests. */
  private assertIndexInBounds(
    source: IScenarioSource,
    requestIndex: number | undefined,
    segments: readonly string[],
    requestCount: number,
  ): void {
    if (requestIndex !== undefined && requestIndex >= requestCount) {
      const reason = `${this.toPointer(segments)} ${requestIndex} is not below the ${requestCount} expected requests`;
      this.refuse(source, segments, reason);
    }
  }

  /** Refuses a second scenario with an id already taken, naming the earlier one. */
  private assertUniqueIds(loaded: readonly ILoadedScenario[]): void {
    const pathById = new Map<string, string>();
    for (const { id, path } of loaded) {
      const earlierPath = pathById.get(id);
      if (earlierPath !== undefined) {
        throw new ScenarioInvalidException(
          { file: path, line: 1, column: 1 },
          `the id '${id}' is also ${earlierPath}`,
        );
      }
      pathById.set(id, path);
    }
  }

  /**
   * Throws at the node `segments` names or, when the file has no such node, at its nearest present
   * ancestor, or at the start of the file.
   */
  private refuse(source: IScenarioSource, segments: readonly string[], reason: string): never {
    for (let length = segments.length; length > 0; length -= 1) {
      const position = source.parsed.positionOf(segments.slice(0, length));
      if (position !== null) {
        throw new ScenarioInvalidException(position, reason);
      }
    }
    throw new ScenarioInvalidException({ file: source.path, line: 1, column: 1 }, reason);
  }

  /** The `/`-joined spelling of a node's segments, as Ajv writes instance paths. */
  private toPointer(segments: readonly string[]): string {
    return `/${segments.join('/')}`;
  }

  /** An operating-system path as the repository-relative POSIX path every message names. */
  private toRepositoryPath(filePath: string): string {
    return toPosixPath(relative(repositoryDirectory, filePath));
  }
}
