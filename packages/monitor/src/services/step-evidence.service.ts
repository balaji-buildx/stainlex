import { MonitorStepStatus } from '../enums/monitor-step-status.enum.js';
import type { IMonitorAssertionConfig } from '../interfaces/i-monitor-assertion-config.js';
import type { IMonitorAssertionResult } from '../interfaces/i-monitor-assertion-result.js';
import type { IMonitorHttpExchange } from '../interfaces/i-monitor-http-exchange.js';
import type { IMonitorHttpRequest } from '../interfaces/i-monitor-http-request.js';
import type { IMonitorRequestSummary } from '../interfaces/i-monitor-request-summary.js';
import type { IMonitorResponseSummary } from '../interfaces/i-monitor-response-summary.js';
import type { IMonitorStepConfig } from '../interfaces/i-monitor-step-config.js';
import type { IRedactionSet } from '../interfaces/i-redaction-set.js';
import type { IStepAssessment } from '../interfaces/i-step-assessment.js';
import type { IStepContext } from '../interfaces/i-step-context.js';
import { AssertionEvaluatorService } from './assertion-evaluator.service.js';
import { ExtractionService } from './extraction.service.js';
import { SecretRedactionService } from './secret-redaction.service.js';

/** The longest response excerpt a report carries (appendix B.2). */
const maxExcerptLength = 500;

/**
 * Reads what a step's exchange shows: the extractions, every assertion, and the redacted request and response
 * summaries a report carries.
 */
export class StepEvidenceService {
  constructor(
    private readonly extraction: ExtractionService = new ExtractionService(),
    private readonly assertions: AssertionEvaluatorService = new AssertionEvaluatorService(),
    private readonly redactor: SecretRedactionService = new SecretRedactionService(),
  ) {}

  /**
   * Runs the step's extractions, then every assertion.
   *
   * @remarks
   * All assertions run after a failed one, so one report shows every failure. An extraction that finds no value
   * is the step's `failure`; the first one is kept and the later ones still run.
   *
   * @param step - the step as written.
   * @param exchange - the response that arrived.
   * @param context - the variables an assertion's `value` reads and the redaction set.
   * @returns the failure, the assertion results and the extracted values.
   * @throws JsonPathUnsupportedException when a path is outside the subset.
   */
  assess(
    step: IMonitorStepConfig,
    exchange: IMonitorHttpExchange,
    context: IStepContext,
  ): IStepAssessment {
    const assessment: IStepAssessment = { failure: null, assertions: [], extracted: {} };
    for (const extraction of step.extract ?? []) {
      const found = this.extraction.extract(extraction, exchange);
      if ('kind' in found) {
        assessment.failure ??= found;
      } else {
        assessment.extracted[found.as] = found.value;
      }
    }
    assessment.assertions = (step.assert ?? []).map((assertion) =>
      this.evaluate(assertion, exchange, context),
    );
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

  /** One assertion's result; `matchesSchema` goes to the schema branch, every other one to the evaluator. */
  private evaluate(
    assertion: IMonitorAssertionConfig,
    exchange: IMonitorHttpExchange,
    context: IStepContext,
  ): IMonitorAssertionResult {
    if (assertion.matchesSchema === true) {
      return this.evaluateSchema();
    }
    return this.assertions.evaluate(assertion, exchange, context.scope, context.redactionSet);
  }

  /**
   * The `matchesSchema` branch. NOT YET BUILT: task 935 replaces this with the Ajv check against the spec's
   * response schema (appendix A.6). Until then the assertion is skipped, so it neither passes nor fails a step.
   */
  private evaluateSchema(): IMonitorAssertionResult {
    return {
      description: 'matchesSchema',
      status: MonitorStepStatus.skipped,
      expected: 'matchesSchema',
      actual: 'not evaluated',
    };
  }
}
