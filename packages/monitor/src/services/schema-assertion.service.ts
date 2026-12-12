import { DiagnosticSeverity } from '@stainlex/diagnostics';
import { isJsonValue, type JsonValue } from '@stainlex/config';

import { matchesSchemaDescription, maxTextLength } from '../constants/monitor-defaults.constant.js';
import { MonitorStepStatus } from '../enums/monitor-step-status.enum.js';
import type { IMonitorHttpExchange } from '../interfaces/i-monitor-http-exchange.js';
import type { IOperationReference } from '../interfaces/i-operation-reference.js';
import type { IResolvedResponseSchema } from '../interfaces/i-resolved-response-schema.js';
import type { ISchemaAssertionOutcome } from '../interfaces/i-schema-assertion-outcome.js';
import type { IStepContext } from '../interfaces/i-step-context.js';
import type { ResponseSchemaService } from './response-schema.service.js';
import { SecretRedactionService } from './secret-redaction.service.js';

/**
 * Evaluates a `matchesSchema` assertion (appendix A.6): the response body against the schema the spec declares for
 * the operation and status.
 *
 * @remarks
 * The one place `matchesSchema` is decided; `AssertionEvaluatorService` never sees it. A missing operation or a
 * body that is not JSON fails the assertion; no schema for the status skips it, never passes it.
 */
export class SchemaAssertionService {
  constructor(
    private readonly schemas: ResponseSchemaService,
    private readonly redactor: SecretRedactionService = new SecretRedactionService(),
  ) {}

  /**
   * Evaluates one `matchesSchema` assertion.
   *
   * @remarks
   * Never throws: an operation that does not match fails the assertion with a `Monitor/OperationNotFound` Warning; a
   * missing SDK model, no schema for the status or a schema with no validator skips it with a reason.
   *
   * @param exchange - the response that arrived.
   * @param operation - the step's operation; `null` when the request matched none.
   * @param context - the SDK model, the run's validator source and lookup cache, and the redaction set.
   * @returns `passed`, `failed` (with the first three errors) or `skipped`, and the Warning, if any. The actual text
   *   is redacted, then cut to the assertion text limit.
   */
  evaluate(
    exchange: IMonitorHttpExchange,
    operation: IOperationReference | null,
    context: IStepContext,
  ): ISchemaAssertionOutcome {
    if (context.apiModel === null) {
      return this.outcome(MonitorStepStatus.skipped, 'the SDK model could not be loaded', context);
    }
    if (operation === null) {
      return this.warn(
        'Monitor/OperationNotFound',
        MonitorStepStatus.failed,
        'no operation in the spec matches the request',
        context,
      );
    }
    const schema = this.schemas.resolve(context.apiModel, operation, exchange.status);
    if (schema === null) {
      return this.warn(
        'Monitor/ResponseSchemaMissing',
        MonitorStepStatus.skipped,
        `no application/json schema for status ${exchange.status}`,
        context,
      );
    }
    const body = this.parseBody(exchange);
    if (body === undefined) {
      return this.outcome(MonitorStepStatus.failed, 'the response body is not JSON', context);
    }
    return this.validate(schema, body, context);
  }

  /**
   * Checks the body; a schema with no validator (Ajv cannot compile it, or the bundle did not pre-compile it) skips
   * the assertion with the source's reason, never passes it.
   */
  private validate(
    schema: IResolvedResponseSchema,
    body: JsonValue,
    context: IStepContext,
  ): ISchemaAssertionOutcome {
    const { validator, reason } = this.schemas.lookUp(
      schema,
      context.validatorSource,
      context.schemaCache,
    );
    if (validator === null) {
      return this.outcome(
        MonitorStepStatus.skipped,
        reason ?? `the schema at ${schema.pointer} has no validator`,
        context,
      );
    }
    const errors = this.schemas.validate(validator, body);
    return errors.length === 0
      ? this.outcome(MonitorStepStatus.passed, 'matches the response schema', context)
      : this.outcome(MonitorStepStatus.failed, errors.join('; '), context);
  }

  /** An outcome carrying a Warning whose message is the redacted reason. */
  private warn(
    code: string,
    status: MonitorStepStatus,
    reason: string,
    context: IStepContext,
  ): ISchemaAssertionOutcome {
    const { result } = this.outcome(status, `${code}: ${reason}`, context);
    return {
      result,
      diagnostic: {
        code,
        severity: DiagnosticSeverity.warning,
        message: this.redactor.redact(`matchesSchema: ${reason}.`, context.redactionSet),
        location: { spec: null, config: null, surface: null },
        target: null,
        fix: null,
      },
    };
  }

  /** The body as JSON; `undefined` when it is not. */
  private parseBody(exchange: IMonitorHttpExchange): JsonValue | undefined {
    let parsed: unknown;
    try {
      parsed = JSON.parse(new TextDecoder().decode(exchange.body));
    } catch {
      return undefined;
    }
    return isJsonValue(parsed) ? parsed : undefined;
  }

  /** An outcome with no Warning; the actual text is redacted first and cut after, so a secret never leaves a prefix. */
  private outcome(
    status: MonitorStepStatus,
    actual: string,
    context: IStepContext,
  ): ISchemaAssertionOutcome {
    const text = this.redactor.redact(actual, context.redactionSet);
    return {
      result: {
        description: matchesSchemaDescription,
        status,
        expected: matchesSchemaDescription,
        actual: text.length > maxTextLength ? `${text.slice(0, maxTextLength - 1)}…` : text,
      },
      diagnostic: null,
    };
  }
}
