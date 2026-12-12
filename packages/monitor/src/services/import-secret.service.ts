import { minSecretLength } from '../constants/secret-shape.constant.js';
import { SecretVerdict } from '../enums/secret-verdict.enum.js';
import { TemplateTokenKind } from '../enums/template-token-kind.enum.js';
import type { ILiteralCandidate } from '../interfaces/i-literal-candidate.js';
import type { IKeptValue } from '../interfaces/i-kept-value.js';
import type { IMonitorCheckFile } from '../interfaces/i-monitor-check-file.js';
import type { IMonitorEnvironmentsFile } from '../interfaces/i-monitor-environments-file.js';
import type { ISecretMoveContext } from '../interfaces/i-secret-move-context.js';
import type { ISecretMoveOutcome } from '../interfaces/i-secret-move-outcome.js';
import type { ImportItemBuilderService } from './import-item-builder.service.js';
import type { MonitorFileRewriterService } from './monitor-file-rewriter.service.js';
import type { SecretShapeService } from './secret-shape.service.js';
import type { TemplateParserService } from './template-parser.service.js';

/**
 * Moves the secrets of an imported Runscope test out of the files the importer writes (F48 acceptance 7, design
 * §11, decision U-6 as ruled 2026-12-10).
 *
 * @remarks
 * Uses {@link SecretShapeService}'s one definition of a secret name and shape, the one the loader's
 * `Monitor/LiteralSecret` warning uses. A secret value reaches no file, item or message; the one place it leaves a call
 * is `ISecretMoveOutcome.secretNames`, which the importer threads to the next check and never writes.
 */
export class ImportSecretService {
  /**
   * @param secretShapeService - tells what looks like a secret.
   * @param templateParserService - tells a literal from a value that holds a template.
   * @param importItemBuilderService - builds the import items and JSON Pointers.
   * @param monitorFileRewriterService - walks every literal of the two files.
   */
  constructor(
    private readonly secretShapeService: SecretShapeService,
    private readonly templateParserService: TemplateParserService,
    private readonly importItemBuilderService: ImportItemBuilderService,
    private readonly monitorFileRewriterService: MonitorFileRewriterService,
  ) {}

  /**
   * Tells whether one literal is a secret.
   *
   * @param name - the key, header, variable or query name it is filed under; `''` when it has none.
   * @param value - the text as written.
   * @param headerName - the HTTP header it is sent under (`SecretShapeService.toHeaderName`); `''` elsewhere.
   * @returns `plain` for empty text or text holding any `{{…}}`; `secretName` when the name is secret-shaped;
   *   `secretValue` when the text is; `plain` otherwise.
   */
  classify(name: string, value: string, headerName: string): SecretVerdict {
    if (value === '' || !this.isLiteral(value)) {
      return SecretVerdict.plain;
    }
    if (this.secretShapeService.isSecretName(name, value)) {
      return SecretVerdict.secretName;
    }
    return this.secretShapeService.isSecretValue(value, headerName)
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
   * Replaces every occurrence of each secret value of a mapped check file and its environments with
   * `{{env.NAME}}`.
   *
   * @param file - the mapped check file, scripts included.
   * @param environments - the mapped environments file.
   * @param secretNames - the secret values earlier checks of the bucket moved, with their names (the previous
   *   outcome's `secretNames`); empty for the first check.
   * @returns copies of both files with no secret left, every replacement (name and place, never value), the plain
   *   `variables` values and base URLs kept for review, one `withChanges` import item per replacement, and the
   *   updated `secretNames` for the next check. The inputs are not changed.
   * @remarks
   * Three walks over the same places (see {@link MonitorFileRewriterService}): the first collects the
   * `{{env.NAME}}` names already used; the second classifies every literal and names each new secret value; the
   * third replaces every literal equal to a named value, whatever its own key or order, so a secret found under
   * `X-API-Key` is also moved out of a plain JSON field, a script or `variables`. A value shorter than
   * `minSecretLength` that only its name flags (`password: test`) is moved only where a secret name or shape flags
   * it, so a common word elsewhere stays as written. One value keeps one name, across checks too; a different value
   * for a taken name takes `_2`, then `_3`. A literal with no name is named by its path,
   * `RUNSCOPE_<TEST>_STEP_<i>_<KEY>`.
   */
  moveSecrets(
    file: IMonitorCheckFile,
    environments: IMonitorEnvironmentsFile,
    secretNames: ReadonlyMap<string, string> = new Map(),
  ): ISecretMoveOutcome {
    const context: ISecretMoveContext = {
      testName: file.name,
      secretNames: new Map(secretNames),
      takenNames: new Set(secretNames.values()),
      movedSecrets: [],
      items: [],
      exemptValues: [],
    };
    this.visit(file, environments, (candidate) => this.takeUsedNames(context, candidate.value));
    this.visit(file, environments, (candidate) => this.nameSecret(context, candidate));
    const replace = (candidate: ILiteralCandidate): string => this.moveLiteral(context, candidate);
    const movedFile = this.monitorFileRewriterService.rewriteCheck(file, replace);
    const movedEnvironments = this.monitorFileRewriterService.rewriteEnvironments(
      environments,
      replace,
    );
    return {
      file: movedFile,
      environments: movedEnvironments,
      movedSecrets: context.movedSecrets,
      keptValues: [...this.listKeptValues(movedFile, movedEnvironments), ...context.exemptValues],
      items: context.items,
      secretNames: context.secretNames,
    };
  }

  /** Walks every literal of both files without changing anything. */
  private visit(
    file: IMonitorCheckFile,
    environments: IMonitorEnvironmentsFile,
    visitor: (candidate: ILiteralCandidate) => void,
  ): void {
    const replace = (candidate: ILiteralCandidate): string => {
      visitor(candidate);
      return candidate.value;
    };
    this.monitorFileRewriterService.rewriteCheck(file, replace);
    this.monitorFileRewriterService.rewriteEnvironments(environments, replace);
  }

  /** Marks each `{{env.NAME}}` of a text as taken, so no moved secret is given a name already in use. */
  private takeUsedNames(context: ISecretMoveContext, value: string): void {
    for (const token of this.templateParserService.parse(value)) {
      if (token.kind === TemplateTokenKind.environment) {
        context.takenNames.add(token.text);
      }
    }
  }

  /** Names a secret value the first time it is seen; one value keeps one name. */
  private nameSecret(context: ISecretMoveContext, candidate: ILiteralCandidate): void {
    const isNew = !context.secretNames.has(candidate.value);
    if (isNew && this.classifyCandidate(candidate) !== SecretVerdict.plain) {
      const base = this.toEnvironmentName(
        candidate.name === ''
          ? this.toPathName(context.testName, candidate.segments)
          : candidate.name,
      );
      let environmentName = base;
      for (let suffix = 2; context.takenNames.has(environmentName); suffix += 1) {
        environmentName = `${base}_${suffix}`;
      }
      context.secretNames.set(candidate.value, environmentName);
      context.takenNames.add(environmentName);
    }
  }

  /** `{{env.NAME}}` for a named secret value, recording the move by name and place; else the literal as written. */
  private moveLiteral(context: ISecretMoveContext, candidate: ILiteralCandidate): string {
    const environmentName = context.secretNames.get(candidate.value);
    const site = this.importItemBuilderService.child(
      {
        testName: context.testName,
        stepIndex: candidate.segments[0] === 'steps' ? Number(candidate.segments[1]) : null,
        sourcePath: '',
      },
      ...candidate.segments,
    );
    if (environmentName === undefined || !this.isMovedHere(candidate)) {
      if (
        this.isLiteral(candidate.value) &&
        this.secretShapeService.isExemptHeaderValue(
          candidate.value,
          this.secretShapeService.toHeaderName(candidate),
        )
      ) {
        context.exemptValues.push({ name: candidate.name, sourcePath: site.sourcePath });
      }
      return candidate.value;
    }
    context.movedSecrets.push({ environmentName, sourcePath: site.sourcePath });
    context.items.push(
      this.importItemBuilderService.exact(
        site,
        `A secret-shaped value moved to {{env.${environmentName}}}.`,
        `Set the environment variable ${environmentName} where the check runs.`,
      ),
    );
    return `{{env.${environmentName}}}`;
  }

  /**
   * Whether a literal equal to a named secret is moved at this site: always for a value of `minSecretLength` or
   * more, else only where its own name or shape flags it.
   */
  private isMovedHere(candidate: ILiteralCandidate): boolean {
    return (
      candidate.value.length >= minSecretLength ||
      this.classifyCandidate(candidate) !== SecretVerdict.plain
    );
  }

  /** {@link classify} of a walked literal, its header name taken from where it sits. */
  private classifyCandidate(candidate: ILiteralCandidate): SecretVerdict {
    return this.classify(
      candidate.name,
      candidate.value,
      this.secretShapeService.toHeaderName(candidate),
    );
  }

  /** `<test>_step_<i>_<rest of the path>` inside a step, else the path itself. */
  private toPathName(testName: string, segments: readonly string[]): string {
    const words = segments[0] === 'steps' ? [testName, 'step', ...segments.slice(1)] : segments;
    return words.join('_');
  }

  /** The `variables` values and base URLs of the moved files that hold no template: plain text left for review. */
  private listKeptValues(
    file: IMonitorCheckFile,
    environments: IMonitorEnvironmentsFile,
  ): IKeptValue[] {
    const kept = this.keepLiterals(file.variables, ['variables']);
    for (const [environmentName, environment] of Object.entries(environments.environments)) {
      const at = ['environments', environmentName];
      if (environment.baseUrl !== undefined) {
        kept.push(...this.keepLiterals({ baseUrl: environment.baseUrl }, at));
      }
      kept.push(...this.keepLiterals(environment.variables, [...at, 'variables']));
    }
    return kept;
  }

  private keepLiterals(
    map: Readonly<Record<string, string>> | undefined,
    at: readonly string[],
  ): IKeptValue[] {
    return Object.entries(map ?? {})
      .filter(([, value]) => this.isLiteral(value))
      .map(([name]) => ({
        name,
        sourcePath: this.importItemBuilderService.child(
          { testName: '', stepIndex: null, sourcePath: '' },
          ...at,
          name,
        ).sourcePath,
      }));
  }

  /** Whether a text holds no `{{…}}` template. */
  private isLiteral(value: string): boolean {
    return this.templateParserService
      .parse(value)
      .every((token) => token.kind === TemplateTokenKind.literal);
  }
}
