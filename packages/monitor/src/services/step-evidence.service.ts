import type { SpecPointerService } from '@stainlex/openapi';

import type { IMonitorAssertionConfig } from '../interfaces/i-monitor-assertion-config.js';
import type { IMonitorHttpExchange } from '../interfaces/i-monitor-http-exchange.js';
import type { IMonitorHttpRequest } from '../interfaces/i-monitor-http-request.js';
import type { IMonitorRequestSummary } from '../interfaces/i-monitor-request-summary.js';
import type { IMonitorResponseSummary } from '../interfaces/i-monitor-response-summary.js';
import type { IMonitorStepConfig } from '../interfaces/i-monitor-step-config.js';
import type { IOperationReference } from '../interfaces/i-operation-reference.js';
import type { IRedactionSet } from '../interfaces/i-redaction-set.js';
import type { ISchemaAssertionOutcome } from '../interfaces/i-schema-assertion-outcome.js';
import type { IStepAssessment } from '../interfaces/i-step-assessment.js';
import type { IStepContext } from '../interfaces/i-step-context.js';
import { AssertionEvaluatorService } from './assertion-evaluator.service.js';
import { ExtractionService } from './extraction.service.js';
import { ResponseSchemaService } from './response-schema.service.js';
import { SchemaAssertionService } from './schema-assertion.service.js';
import { SecretRedactionService } from './secret-redaction.service.js';

/** The longest response excerpt a report carries (appendix B.2). */
const maxExcerptLength = 500;

/**
 * Reads what a step's exchange shows: the extractions, every assertion, and the redacted request and response
 * summaries a report carries.
 */
export class StepEvidenceService {
  private readonly schemaAssertion: SchemaAssertionService;

  /** @param pointers - the one shared pointer service the schema check reads the spec with. */
  constructor(
    pointers: SpecPointerService,
    private readonly extraction: ExtractionService = new ExtractionService(),
    private readonly assertions: AssertionEvaluatorService = new AssertionEvaluatorService(),
    private readonly redactor: SecretRedactionService = new SecretRedactionService(),
  ) {
    this.schemaAssertion = new SchemaAssertionService(new ResponseSchemaService(pointers));
  }

  /**
   * Runs the step's extractions, then every assertion.
   *
   * @remarks
   * All assertions run after a failed one, so one report shows every failure. An extraction that finds no value
   * is the step's `failure`; the first one is kept and the later ones still run.
   *
   * @param step - the step as written.
   * @param exchange - the response that arrived.
   * @param context - the variables an assertion's `value` reads, the redaction set and the schema check's SDK model.
   * @param operation - the step's operation for `matchesSchema`; `null` when the request matched none.
   * @returns the failure, the assertion results, the extracted values and the Warnings the assertions raised.
   * @throws JsonPathUnsupportedException when a path is outside the subset.
   */
  assess(
    step: IMonitorStepConfig,
    exchange: IMonitorHttpExchange,
    context: IStepContext,
    operation: IOperationReference | null,
  ): IStepAssessment {
    const assessment: IStepAssessment = {
      failure: null,
      assertions: [],
      extracted: {},
      diagnostics: [],
    };
    for (const extraction of step.extract ?? []) {
      const found = this.extraction.extract(extraction, exchange);
      if ('kind' in found) {
        assessment.failure ??= found;
      } else {
        assessment.extracted[found.as] = found.value;
      }
    }
    for (const assertion of step.assert ?? []) {
      const { result, diagnostic } = this.evaluate(assertion, exchange, context, operation);
      assessment.assertions.push(result);
      if (diagnostic !== null) {
        assessment.diagnostics.push(diagnostic);
      }
    }
    return assessment;
  }

  /**
   * Summarizes a request for a report.
   *
   * @param request - the request as sent.
   * @param redaction - the secrets to remove.
   * @returns the method and the redacted URL.
   */
  summarizeRequest(request: IMonitorHttpRequest, redaction: IRedactionSet): IMonitorRequestSummary {
    return { method: request.method, url: this.redactor.redact(request.url, redaction) };
  }

  /**
   * Summarizes a response for a report.
   *
   * @param exchange - the exchange that held a response.
   * @param redaction - the secrets to remove, before the excerpt is cut.
   * @returns the status, time, size and the redacted start of the body.
   */
  summarizeResponse(
    exchange: IMonitorHttpExchange,
    redaction: IRedactionSet,
  ): IMonitorResponseSummary {
    const text = this.redactor.redact(new TextDecoder().decode(exchange.body), redaction);
    return {
      status: exchange.status,
      timeMs: exchange.timeMs,
      sizeBytes: exchange.body.byteLength,
      excerpt: text.length > maxExcerptLength ? `${text.slice(0, maxExcerptLength - 1)}…` : text,
    };
  }

  /** One assertion's result; `matchesSchema` goes to the schema check, every other one to the evaluator. */
  private evaluate(
    assertion: IMonitorAssertionConfig,
    exchange: IMonitorHttpExchange,
    context: IStepContext,
    operation: IOperationReference | null,
  ): ISchemaAssertionOutcome {
    if (assertion.matchesSchema === true) {
      return this.schemaAssertion.evaluate(exchange, operation, context);
    }
    return {
      result: this.assertions.evaluate(assertion, exchange, context.scope, context.redactionSet),
      diagnostic: null,
    };
  }
}
