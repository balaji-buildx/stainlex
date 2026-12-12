import { DiagnosticSeverity } from '@stainlex/diagnostics';
import { beforeAll, describe, expect, it } from 'vitest';

import { SpecPointerService } from '@stainlex/openapi';

import { MonitorStepStatus } from '../enums/monitor-step-status.enum.js';
import type { IMonitorApiModel } from '../interfaces/i-monitor-api-model.js';
import type { IMonitorHttpExchange } from '../interfaces/i-monitor-http-exchange.js';
import type { IResolvedResponseSchema } from '../interfaces/i-resolved-response-schema.js';
import { AjvCompilingValidatorSource } from './ajv-compiling.validator-source.js';
import { buildCardsApiModel, cardsStepContext } from './operation-model.spec-support.js';
import { ResponseSchemaService } from './response-schema.service.js';
import { SchemaAssertionService } from './schema-assertion.service.js';

const getCard = { specPointer: '/paths/~1cards~1{card_id}/get' };
const secret = 'sk-live-compile-secret';
let apiModel: IMonitorApiModel;

beforeAll(async () => {
  apiModel = await buildCardsApiModel();
});

/** An exchange with a status and a JSON body. */
function exchangeOf(status: number, body: string): IMonitorHttpExchange {
  return {
    status,
    headers: {},
    body: new TextEncoder().encode(body),
    timeMs: 1,
    failure: null,
  };
}

/** A resolver that finds a schema Ajv cannot compile and names the secret in it. */
class UncompilableSchemaService extends ResponseSchemaService {
  override resolve(): IResolvedResponseSchema {
    return { pointer: '/broken', schema: { type: 'nope', title: secret }, openapiVersion: '3.0' };
  }
}

/** A resolver whose schema requires a property with a very long name, so the failure text is cut. */
class LongNameSchemaService extends ResponseSchemaService {
  override resolve(): IResolvedResponseSchema {
    return {
      pointer: '/long',
      schema: { type: 'object', required: ['n'.repeat(400)] },
      openapiVersion: '3.0',
    };
  }
}

describe('SchemaAssertionService (F48, task 935)', () => {
  const context = (): ReturnType<typeof cardsStepContext> => cardsStepContext(apiModel, {});

  it('skips with a ResponseSchemaMissing Warning when the status has no schema', () => {
    const { result, diagnostic } = new SchemaAssertionService(
      new ResponseSchemaService(new SpecPointerService()),
    ).evaluate(exchangeOf(404, '{}'), getCard, context());
    expect(result.status).toBe(MonitorStepStatus.skipped);
    expect(diagnostic?.code).toBe('Monitor/ResponseSchemaMissing');
    expect(diagnostic?.severity).toBe(DiagnosticSeverity.warning);
  });

  it('skips, with a reason and no throw, when the schema cannot be compiled', () => {
    const { result, diagnostic } = new SchemaAssertionService(
      new UncompilableSchemaService(new SpecPointerService()),
    ).evaluate(exchangeOf(200, '{}'), getCard, {
      ...context(),
      redactionSet: { secrets: [{ name: 'S', value: secret }] },
    });
    expect(result.status).toBe(MonitorStepStatus.skipped);
    expect(result.actual).toContain('/broken');
    expect(result.actual).not.toContain(secret);
    expect(diagnostic).toBeNull();
  });

  it('ends a cut actual text with an ellipsis', () => {
    const { result } = new SchemaAssertionService(
      new ResponseSchemaService(new SpecPointerService()),
    ).evaluate(exchangeOf(200, '{}'), getCard, {
      ...context(),
      apiModel: { ...apiModel, model: apiModel.model },
      validatorSource: new AjvCompilingValidatorSource(),
    });
    expect(result.actual.endsWith('…')).toBe(false);
    const long = new SchemaAssertionService(
      new LongNameSchemaService(new SpecPointerService()),
    ).evaluate(exchangeOf(200, '{}'), getCard, context());
    expect(long.result.actual).toHaveLength(200);
    expect(long.result.actual.endsWith('…')).toBe(true);
  });

  it('skips when the SDK model is null', () => {
    const { result } = new SchemaAssertionService(
      new ResponseSchemaService(new SpecPointerService()),
    ).evaluate(exchangeOf(200, '{}'), getCard, {
      ...context(),
      apiModel: null,
    });
    expect(result.status).toBe(MonitorStepStatus.skipped);
  });
});
