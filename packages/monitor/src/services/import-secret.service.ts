import { SecretVerdict } from '../enums/secret-verdict.enum.js';
import { TemplateTokenKind } from '../enums/template-token-kind.enum.js';
import type { ILiteralCandidate } from '../interfaces/i-literal-candidate.js';
import type { IMonitorCheckFile } from '../interfaces/i-monitor-check-file.js';
import type { IMonitorEnvironmentConfig } from '../interfaces/i-monitor-environment-config.js';
import type { IMonitorEnvironmentsFile } from '../interfaces/i-monitor-environments-file.js';
import type { IMonitorRequestConfig } from '../interfaces/i-monitor-request-config.js';
import type { IMonitorStepConfig } from '../interfaces/i-monitor-step-config.js';
import type { IMonitorStepScriptsConfig } from '../interfaces/i-monitor-step-scripts-config.js';
import type { ISecretMoveContext } from '../interfaces/i-secret-move-context.js';
import type { ISecretMoveOutcome } from '../interfaces/i-secret-move-outcome.js';
import type { ImportItemBuilderService } from './import-item-builder.service.js';
import type { LiteralRewriterService } from './literal-rewriter.service.js';
import type { SecretShapeService } from './secret-shape.service.js';
import type { TemplateParserService } from './template-parser.service.js';

/**
 * Moves the secrets of an imported Runscope test out of the files the importer writes (F48 acceptance 7, design
 * §11, decision U-6 as ruled 2026-12-10).
 *
 * @remarks
 * Uses {@link SecretShapeService}'s one definition of a secret, so the importer moves exactly what the loader's
 * `Monitor/LiteralSecret` warns on. A secret value is held only for the length of one {@link moveSecrets} call and
 * reaches no returned value, item, file or message.
 */
export class ImportSecretService {
  /**
   * @param secretShapeService - tells what looks like a secret.
   * @param templateParserService - tells a literal from a value that holds a template.
   * @param importItemBuilderService - builds the import items and JSON Pointers.
   * @param literalRewriterService - finds the literals inside URLs, scripts and JSON values.
   */
  constructor(
    private readonly secretShapeService: SecretShapeService,
    private readonly templateParserService: TemplateParserService,
    private readonly importItemBuilderService: ImportItemBuilderService,
    private readonly literalRewriterService: LiteralRewriterService,
  ) {}

  /**
   * Tells whether one literal is a secret.
   *
   * @param name - the key, header, variable or query name it is filed under; `''` when it has none.
   * @param value - the text as written.
   * @returns `plain` for empty text or text holding any `{{…}}`; `secretName` when the name is secret-shaped;
   *   `secretValue` when the text is; `plain` otherwise.
   */
  classify(name: string, value: string): SecretVerdict {
    if (value === '' || !this.isLiteral(value)) {
      return SecretVerdict.plain;
    }
    if (this.secretShapeService.isSecretName(name)) {
      return SecretVerdict.secretName;
    }
    return this.secretShapeService.isSecretValue(value)
      ? SecretVerdict.secretValue
      : SecretVerdict.plain;
  }

  /**
   * Names the environment variable an imported secret moves to.
   *
   * @param name - the literal's name, or its path for a literal with none.
   * @returns `RUNSCOPE_` and the name in upper snake case: `X-API-Key` gives `RUNSCOPE_X_API_KEY`, `apiKey` gives
   *   `RUNSCOPE_API_KEY`.
   */
  toEnvironmentName(name: string): string {
    const snake = name
      .replaceAll(/([a-z0-9])([A-Z])/g, '$1_$2')
      .replaceAll(/[^A-Za-z0-9]+/g, '_')
      .replaceAll(/^_+|_+$/g, '')
      .toUpperCase();
    return snake === '' ? 'RUNSCOPE' : `RUNSCOPE_${snake}`;
  }

  /**
   * Replaces every secret-shaped literal of a mapped check file and its environments with `{{env.NAME}}`.
   *
   * @param file - the mapped check file, scripts included.
   * @param environments - the mapped environments file.
   * @returns copies of both files with no secret left, every replacement (name and place, never value), the plain
   *   `variables` values and base URLs kept for review, and one `exact` import item per replacement. The inputs are
   *   not changed.
   * @remarks
   * Scanned: check and environment `variables`, environment `headers` and `baseUrl`, and each step's request
   * headers, query, form and multipart values, `json` and `text` bodies, URL user info and query values, `with`
   * payloads and every script string literal (whose text alone becomes `{{env.NAME}}`). One value keeps one name; a
   * second value for a name takes `_2`, then `_3`. A literal with no name is named by its path,
   * `RUNSCOPE_<TEST>_STEP_<i>_<KEY>`.
   */
  moveSecrets(file: IMonitorCheckFile, environments: IMonitorEnvironmentsFile): ISecretMoveOutcome {
    const context: ISecretMoveContext = {
      testName: file.name,
      namesByValue: new Map(),
      takenNames: new Set(),
      movedSecrets: [],
      keptValues: [],
      items: [],
    };
    const movedFile: IMonitorCheckFile = { ...file };
    if (file.variables !== undefined) {
      movedFile.variables = this.moveVariables(context, file.variables, ['variables']);
    }
    movedFile.steps = file.steps.map((step, index) =>
      this.moveStep(context, step, ['steps', String(index)]),
    );
    const movedEnvironments: IMonitorEnvironmentsFile = {
      ...environments,
      environments: Object.fromEntries(
        Object.entries(environments.environments).map(([name, environment]) => [
          name,
          this.moveEnvironment(context, environment, ['environments', name]),
        ]),
      ),
    };
    return {
      file: movedFile,
      environments: movedEnvironments,
      movedSecrets: context.movedSecrets,
      keptValues: context.keptValues,
      items: context.items,
    };
  }

  private moveStep(
    context: ISecretMoveContext,
    step: IMonitorStepConfig,
    at: readonly string[],
  ): IMonitorStepConfig {
    const moved: IMonitorStepConfig = { ...step };
    if (step.request !== undefined) {
      moved.request = this.moveRequest(context, step.request, [...at, 'request']);
    }
    if (step.with !== undefined) {
      moved.with = this.literalRewriterService.rewriteRecord(
        step.with,
        [...at, 'with'],
        (candidate) => this.moveLiteral(context, candidate),
      );
    }
    if (step.scripts !== undefined) {
      moved.scripts = this.moveScripts(context, step.scripts, [...at, 'scripts']);
    }
    return moved;
  }

  private moveRequest(
    context: ISecretMoveContext,
    request: IMonitorRequestConfig,
    at: readonly string[],
  ): IMonitorRequestConfig {
    const moved: IMonitorRequestConfig = { ...request };
    if (request.url !== undefined) {
      moved.url = this.literalRewriterService.rewriteUrl(request.url, [...at, 'url'], (candidate) =>
        this.moveLiteral(context, candidate),
      );
    }
    if (request.headers !== undefined) {
      moved.headers = this.moveMap(context, request.headers, [...at, 'headers']);
    }
    if (request.query !== undefined) {
      moved.query = this.moveMap(context, request.query, [...at, 'query']);
    }
    if (request.form !== undefined) {
      moved.form = this.moveMap(context, request.form, [...at, 'form']);
    }
    this.moveBodies(context, request, moved, at);
    return moved;
  }

  /** The `json`, `text` and `multipart` bodies, written into `moved`. */
  private moveBodies(
    context: ISecretMoveContext,
    request: IMonitorRequestConfig,
    moved: IMonitorRequestConfig,
    at: readonly string[],
  ): void {
    if (request.json !== undefined) {
      moved.json = this.literalRewriterService.rewriteJson(
        request.json,
        '',
        [...at, 'json'],
        (candidate) => this.moveLiteral(context, candidate),
      );
    }
    if (request.text !== undefined) {
      moved.text = this.moveLiteral(context, {
        name: '',
        value: request.text,
        segments: [...at, 'text'],
      });
    }
    if (request.multipart !== undefined) {
      moved.multipart = request.multipart.map((part, index) => ({
        ...part,
        value: this.moveLiteral(context, {
          name: part.name,
          value: part.value,
          segments: [...at, 'multipart', String(index), 'value'],
        }),
      }));
    }
  }

  private moveScripts(
    context: ISecretMoveContext,
    scripts: IMonitorStepScriptsConfig,
    at: readonly string[],
  ): IMonitorStepScriptsConfig {
    const moved: IMonitorStepScriptsConfig = { ...scripts };
    const replace = (candidate: ILiteralCandidate): string => this.moveLiteral(context, candidate);
    if (scripts.before !== undefined) {
      moved.before = this.literalRewriterService.rewriteScript(
        scripts.before,
        [...at, 'before'],
        replace,
      );
    }
    if (scripts.after !== undefined) {
      moved.after = this.literalRewriterService.rewriteScript(
        scripts.after,
        [...at, 'after'],
        replace,
      );
    }
    return moved;
  }

  private moveEnvironment(
    context: ISecretMoveContext,
    environment: IMonitorEnvironmentConfig,
    at: readonly string[],
  ): IMonitorEnvironmentConfig {
    const moved: IMonitorEnvironmentConfig = { ...environment };
    if (environment.baseUrl !== undefined) {
      moved.baseUrl = this.literalRewriterService.rewriteUrl(
        environment.baseUrl,
        [...at, 'baseUrl'],
        (candidate) => this.moveLiteral(context, candidate),
      );
      this.keepWhenLiteral(context, 'baseUrl', moved.baseUrl, [...at, 'baseUrl']);
    }
    if (environment.variables !== undefined) {
      moved.variables = this.moveVariables(context, environment.variables, [...at, 'variables']);
    }
    if (environment.headers !== undefined) {
      moved.headers = this.moveMap(context, environment.headers, [...at, 'headers']);
    }
    return moved;
  }

  /** A `variables` map: each plain value left as written is listed for review. */
  private moveVariables(
    context: ISecretMoveContext,
    variables: Readonly<Record<string, string>>,
    at: readonly string[],
  ): Record<string, string> {
    const moved = this.moveMap(context, variables, at);
    for (const [name, value] of Object.entries(moved)) {
      if (value === variables[name]) {
        this.keepWhenLiteral(context, name, value, [...at, name]);
      }
    }
    return moved;
  }

  private moveMap(
    context: ISecretMoveContext,
    map: Readonly<Record<string, string>>,
    at: readonly string[],
  ): Record<string, string> {
    return Object.fromEntries(
      Object.entries(map).map(([name, value]) => [
        name,
        this.moveLiteral(context, { name, value, segments: [...at, name] }),
      ]),
    );
  }

  /** The literal as written when plain, else `{{env.NAME}}`, recording the move by name and place. */
  private moveLiteral(context: ISecretMoveContext, candidate: ILiteralCandidate): string {
    if (this.classify(candidate.name, candidate.value) === SecretVerdict.plain) {
      return candidate.value;
    }
    const environmentName = this.claimName(context, candidate);
    const site = this.importItemBuilderService.child(
      {
        testName: context.testName,
        stepIndex: this.toStepIndex(candidate.segments),
        sourcePath: '',
      },
      ...candidate.segments,
    );
    context.movedSecrets.push({ environmentName, sourcePath: site.sourcePath });
    context.items.push(
      this.importItemBuilderService.exact(
        site,
        `A secret-shaped value moved to {{env.${environmentName}}}; set ${environmentName} where the check runs.`,
      ),
    );
    return `{{env.${environmentName}}}`;
  }

  /** The name the value already has, else its own name (or path) with `_2`, `_3`… when taken. */
  private claimName(context: ISecretMoveContext, candidate: ILiteralCandidate): string {
    const known = context.namesByValue.get(candidate.value);
    if (known !== undefined) {
      return known;
    }
    const base = this.toEnvironmentName(
      candidate.name === ''
        ? this.toPathName(context.testName, candidate.segments)
        : candidate.name,
    );
    let environmentName = base;
    for (let suffix = 2; context.takenNames.has(environmentName); suffix += 1) {
      environmentName = `${base}_${suffix}`;
    }
    context.namesByValue.set(candidate.value, environmentName);
    context.takenNames.add(environmentName);
    return environmentName;
  }

  /** `<test>_step_<i>_<rest of the path>` inside a step, else the path itself. */
  private toPathName(testName: string, segments: readonly string[]): string {
    const words = segments[0] === 'steps' ? [testName, 'step', ...segments.slice(1)] : segments;
    return words.join('_');
  }

  private toStepIndex(segments: readonly string[]): number | null {
    return segments[0] === 'steps' ? Number(segments[1]) : null;
  }

  private keepWhenLiteral(
    context: ISecretMoveContext,
    name: string,
    value: string,
    at: readonly string[],
  ): void {
    if (!this.isLiteral(value)) {
      return;
    }
    const site = this.importItemBuilderService.child(
      { testName: context.testName, stepIndex: null, sourcePath: '' },
      ...at,
    );
    context.keptValues.push({ name, sourcePath: site.sourcePath });
  }

  /** Whether a text holds no `{{…}}` template. */
  private isLiteral(value: string): boolean {
    return this.templateParserService
      .parse(value)
      .every((token) => token.kind === TemplateTokenKind.literal);
  }
}
