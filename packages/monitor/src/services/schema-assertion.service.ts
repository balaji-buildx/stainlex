import { isJsonValue, type JsonValue } from '@stainlex/config';

import { maxTextLength } from '../constants/monitor-defaults.constant.js';
import { MonitorStepStatus } from '../enums/monitor-step-status.enum.js';
import type { IMonitorAssertionResult } from '../interfaces/i-monitor-assertion-result.js';
import type { IMonitorHttpExchange } from '../interfaces/i-monitor-http-exchange.js';
import type { IOperationReference } from '../interfaces/i-operation-reference.js';
import type { IStepContext } from '../interfaces/i-step-context.js';
import { ResponseSchemaService } from './response-schema.service.js';
import { SecretRedactionService } from './secret-redaction.service.js';

const description = 'matchesSchema';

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
    private readonly schemas: ResponseSchemaService = new ResponseSchemaService(),
    private readonly redactor: SecretRedactionService = new SecretRedactionService(),
  ) {}

  /**
   * Evaluates one `matchesSchema` assertion.
   *
   * @param exchange - the response that arrived.
   * @param operation - the step's operation; `null` when the request matched none.
   * @param context - the SDK model, the run's Ajv instance and schema cache, and the redaction set.
   * @returns `passed`, `failed` (with the first three errors) or `skipped` (no schema for the status). The actual
   *   text is redacted, then cut to the assertion text limit.
   */
  evaluate(
    exchange: IMonitorHttpExchange,
    operation: IOperationReference | null,
    context: IStepContext,
  ): IMonitorAssertionResult {
    if (context.apiModel === null) {
      return this.result(
        MonitorStepStatus.failed,
        'Monitor/ApiModelUnavailable: the SDK model could not be loaded',
        context,
      );
    }
    if (operation === null) {
      return this.result(
        MonitorStepStatus.failed,
        'Monitor/OperationNotFound: no operation in the spec matches the request',
        context,
      );
    }
    const schema = this.schemas.resolve(context.apiModel, operation, exchange.status);
    if (schema === null) {
      return this.result(
        MonitorStepStatus.skipped,
        `Monitor/ResponseSchemaMissing: no application/json schema for status ${exchange.status}`,
        context,
      );
    }
    const body = this.parseBody(exchange);
    if (body === undefined) {
      return this.result(MonitorStepStatus.failed, 'the response body is not JSON', context);
    }
    const errors = this.schemas.validate(schema, body, context.ajv, context.schemaCache);
    return errors.length === 0
      ? this.result(MonitorStepStatus.passed, 'matches the response schema', context)
      : this.result(MonitorStepStatus.failed, errors.join('; '), context);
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

  /** A result whose actual text is redacted first and cut after, so a secret never leaves a prefix. */
  private result(
    status: MonitorStepStatus,
    actual: string,
    context: IStepContext,
  ): IMonitorAssertionResult {
    const text = this.redactor.redact(actual, context.redactionSet);
    return {
      description,
      status,
      expected: description,
      actual: text.length > maxTextLength ? `${text.slice(0, maxTextLength - 1)}…` : text,
    };
  }
}
