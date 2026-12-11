import { DiagnosticSeverity, type IDiagnostic } from '@stainlex/diagnostics';
import type { IOpenApiServer } from '@stainlex/openapi';

import { TemplateTokenKind } from '../enums/template-token-kind.enum.js';
import type { ICheckPreflight } from '../interfaces/i-check-preflight.js';
import type { ILoadedCheck } from '../interfaces/i-loaded-check.js';
import type { IMonitorApiModel } from '../interfaces/i-monitor-api-model.js';
import type { IMonitorEnvironmentConfig } from '../interfaces/i-monitor-environment-config.js';
import type { IPreflightScope } from '../interfaces/i-preflight-scope.js';
import type { CheckFileDiagnosticService } from './check-file-diagnostic.service.js';
import { SecretRedactionService } from './secret-redaction.service.js';
import { TemplateParserService } from './template-parser.service.js';

/** A `{variable}` of a server URL. */
const serverVariablePattern = /\{([^}]+)\}/gu;

/** The built-in variable a request's `path` is joined to. */
const baseUrlVariable = 'baseUrl';

/**
 * Decides, before a check runs, whether it can run and with what (F48, design §5 steps 2 and 3): its environment,
 * its base URL, its missing environment variables and its redaction set.
 */
export class CheckPreflightService {
  /**
   * @param diagnostics - builds the located `Monitor/*` diagnostics.
   * @param redaction - builds the check's redaction set.
   * @param templates - finds `{{env.NAME}}` and `{{baseUrl}}` in a text.
   */
  constructor(
    private readonly diagnostics: CheckFileDiagnosticService,
    private readonly redaction: SecretRedactionService = new SecretRedactionService(),
    private readonly templates: TemplateParserService = new TemplateParserService(),
  ) {}

  /**
   * Checks that a check can run.
   *
   * @remarks
   * Every `{{env.NAME}}` the check uses must be set, except the Slack webhook's, which only notifying reads, and so
   * must every one its environment's `headers` and `variables` use; each unset one raises
   * `Monitor/EnvironmentVariableMissing`. A check that needs the SDK model (a `call` step, a `matchesSchema` assertion
   * or a base URL from the spec) raises `Monitor/ApiModelUnavailable` when the run has none. Either Error skips the
   * check. The redaction set holds every environment value the check or its environment names, and the credential
   * variables of the SDK client when the check has a `call` step.
   *
   * @param check - the loaded check.
   * @param scope - the run's environment, `--environment`, environments file and SDK model.
   * @returns the base URL, the missing names, the redaction set and the diagnostics.
   */
  preflight(check: ILoadedCheck, scope: IPreflightScope): ICheckPreflight {
    const environmentConfigNames = this.listEnvironmentConfigNames(check, scope);
    const missingEnvironmentNames = this.listRequiredNames(check, environmentConfigNames).filter(
      (name) => !Object.hasOwn(scope.environment, name),
    );
    const diagnostics = missingEnvironmentNames.map((name) =>
      this.raise(
        check,
        'Monitor/EnvironmentVariableMissing',
        `Check "${check.file.name}" uses {{env.${name}}}, which is not set; the check is skipped.`,
      ),
    );
    if (scope.apiModel === null && this.requiresApiModel(check, scope)) {
      diagnostics.push(
        this.raise(
          check,
          'Monitor/ApiModelUnavailable',
          `Check "${check.file.name}" needs the SDK model (a call step, a matchesSchema assertion or a base URL from the spec), and it could not be built from the spec and config; the check is skipped.`,
        ),
      );
    }
    return {
      baseUrl: this.resolveBaseUrl(check, scope),
      missingEnvironmentNames,
      redactionSet: this.redaction.buildRedactionSet(scope.environment, [
        ...check.environmentNames,
        ...environmentConfigNames,
        ...this.listCredentialNames(check, scope.apiModel),
      ]),
      diagnostics,
    };
  }

  /**
   * Finds the check's environment: `--environment`, else the check's own (design §5 step 3).
   *
   * @param check - the loaded check.
   * @param scope - the run's `--environment` and environments file.
   * @returns the environment's variables and headers; `null` when none is named or the file lacks it.
   */
  resolveEnvironmentConfig(
    check: ILoadedCheck,
    scope: IPreflightScope,
  ): IMonitorEnvironmentConfig | null {
    const name = this.resolveEnvironmentName(check, scope);
    return (name === null ? undefined : scope.environmentsFile?.environments[name]) ?? null;
  }

  /**
   * Whether the run must load the SDK model for this check (design §5 step 2): it has a `call` step or a
   * `matchesSchema` assertion, or it joins a `path` (or reads `{{baseUrl}}`) without an environment base URL.
   *
   * @param check - the loaded check.
   * @param scope - the run's `--environment` and environments file; the model is not read.
   * @returns `true` when the model is needed.
   */
  requiresApiModel(check: ILoadedCheck, scope: IPreflightScope): boolean {
    return (
      this.readsApiModel(check) ||
      (this.resolveEnvironmentConfig(check, scope)?.baseUrl === undefined &&
        this.readsBaseUrl(check))
    );
  }

  /** Whether a step calls an SDK method or validates a response against the spec. */
  private readsApiModel(check: ILoadedCheck): boolean {
    return check.steps.some(
      ({ config }) =>
        config.call !== undefined ||
        (config.assert ?? []).some((assertion) => assertion.matchesSchema === true),
    );
  }

  /** Whether a request step joins a `path` to `{{baseUrl}}` or names `{{baseUrl}}` in its URL. */
  private readsBaseUrl(check: ILoadedCheck): boolean {
    return check.steps.some(({ config: { request } }) => {
      if (request === undefined) {
        return false;
      }
      return (
        request.path !== undefined ||
        this.templates
          .parse(request.url ?? '')
          .some(({ kind, text }) => kind === TemplateTokenKind.variable && text === baseUrlVariable)
      );
    });
  }

  /** The names a check needs set: its own, less the Slack webhook's, and its environment's; sorted, once each. */
  private listRequiredNames(
    check: ILoadedCheck,
    environmentConfigNames: readonly string[],
  ): readonly string[] {
    const webhookNames = this.listEnvironmentNames(check.file.slack?.webhook ?? '');
    const checkNames = check.environmentNames.filter((name) => !webhookNames.includes(name));
    return [...new Set([...checkNames, ...environmentConfigNames])].sort();
  }

  /** Every `{{env.NAME}}` of the check's environment's `headers` and `variables` values. */
  private listEnvironmentConfigNames(
    check: ILoadedCheck,
    scope: IPreflightScope,
  ): readonly string[] {
    const config = this.resolveEnvironmentConfig(check, scope);
    return [
      ...Object.values(config?.headers ?? {}),
      ...Object.values(config?.variables ?? {}),
    ].flatMap((text) => this.listEnvironmentNames(text));
  }

  /** The environment's base URL, else the SDK model's environment of that name, else the spec's first server. */
  private resolveBaseUrl(check: ILoadedCheck, scope: IPreflightScope): string | null {
    const configured = this.resolveEnvironmentConfig(check, scope)?.baseUrl;
    if (configured !== undefined) {
      return configured;
    }
    if (scope.apiModel === null) {
      return null;
    }
    const name = this.resolveEnvironmentName(check, scope);
    const named = scope.apiModel.model.client.environments.find(
      (environment) => environment.name === name,
    );
    const server = scope.apiModel.spec.document.servers?.[0];
    return named?.baseUrl ?? (server === undefined ? null : this.expandServerUrl(server));
  }

  /** A server URL with each `{variable}` replaced by its default; an undeclared one stays as written. */
  private expandServerUrl(server: IOpenApiServer): string {
    return server.url.replace(
      serverVariablePattern,
      (token: string, name: string) => server.variables?.[name]?.default ?? token,
    );
  }

  /** `--environment`, else the check's `environment`, else none. */
  private resolveEnvironmentName(check: ILoadedCheck, scope: IPreflightScope): string | null {
    return scope.environmentName ?? check.file.environment ?? null;
  }

  /** The environment variables of the SDK client's credential options, when the check has a `call` step. */
  private listCredentialNames(
    check: ILoadedCheck,
    apiModel: IMonitorApiModel | null,
  ): readonly string[] {
    if (apiModel === null || !check.steps.some(({ config }) => config.call !== undefined)) {
      return [];
    }
    return apiModel.model.client.options
      .filter((option) => option.securitySchemeName !== null)
      .flatMap((option) =>
        option.environmentVariable === null ? [] : [option.environmentVariable],
      );
  }

  /** Every `{{env.NAME}}` of one text. */
  private listEnvironmentNames(text: string): readonly string[] {
    return this.templates
      .parse(text)
      .filter(({ kind }) => kind === TemplateTokenKind.environment)
      .map(({ text: name }) => name);
  }

  /** An Error located at the top of the check file. */
  private raise(check: ILoadedCheck, code: string, message: string): IDiagnostic {
    return this.diagnostics.build(
      code,
      DiagnosticSeverity.error,
      message,
      this.diagnostics.locate(check.path, check.positions, []),
    );
  }
}
