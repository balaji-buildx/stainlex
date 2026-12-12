import type { ErrorObject } from 'ajv';
import { type IJsonObject, isJsonObject, type JsonValue } from '@stainlex/config';
import type { SpecPointerService } from '@stainlex/openapi';

import type { IDocumentValidator } from '../interfaces/i-document-validator.js';
import type { IMonitorApiModel } from '../interfaces/i-monitor-api-model.js';
import type { IOperationReference } from '../interfaces/i-operation-reference.js';
import type { IResolvedResponseSchema } from '../interfaces/i-resolved-response-schema.js';
import type { IResponseValidatorLookup } from '../interfaces/i-response-validator-lookup.js';
import type { ISchemaValidatorSource } from '../ports/schema-validator-source.port.js';

/** The most Ajv errors a failure text names (appendix A.6). */
const maxReportedErrors = 3;

/** The media type whose schema is read. */
const jsonMediaType = 'application/json';

/**
 * Finds an operation's response schema in the raw spec and checks a response body against it (appendix A.6).
 *
 * @remarks
 * Stateless: the run's validator source and its lookup cache are passed in from the run context. It never compiles;
 * the source does (M16), so no Ajv code runs here.
 */
export class ResponseSchemaService {
  /** @param pointers - the one shared pointer service, which reads the spec and the body by JSON pointer. */
  constructor(private readonly pointers: SpecPointerService) {}

  /**
   * Finds the schema an operation declares for a status.
   *
   * @remarks
   * The response is the exact status code, then `2XX`-style class, then `default`; the schema is its
   * `application/json` media type. A response that is a `$ref` into the spec is followed.
   *
   * @param apiModel - the SDK model and raw spec.
   * @param operation - the operation's reference.
   * @param status - the response's HTTP status.
   * @returns the schema, or `null` when the status has no declared JSON schema.
   */
  resolve(
    apiModel: IMonitorApiModel,
    operation: IOperationReference,
    status: number,
  ): IResolvedResponseSchema | null {
    const spec = apiModel.spec.bundledDocument;
    const responses = this.pointers.readAt(spec, `${operation.specPointer}/responses`);
    if (responses === undefined || !isJsonObject(responses)) {
      return null;
    }
    const key = [String(status), `${Math.floor(status / 100)}XX`, 'default'].find((candidate) =>
      Object.hasOwn(responses, candidate),
    );
    if (key === undefined) {
      return null;
    }
    const pointer = `${operation.specPointer}/responses/${key}`;
    const response = this.followReference(spec, responses[key]);
    const media = response === undefined ? undefined : this.mediaSchema(response);
    if (media === undefined) {
      return null;
    }
    const components = spec.components;
    return {
      pointer: `${pointer}/content/${jsonMediaType.replace('/', '~1')}/schema`,
      schema: components === undefined ? media : { ...media, components },
      openapiVersion: apiModel.spec.openapiVersion,
    };
  }

  /**
   * Looks up a resolved schema's validator, once per pointer per run.
   *
   * @param schema - the resolved schema.
   * @param source - the run's validator source.
   * @param cache - the run's lookups by pointer; a miss asks the source and is stored, a missing validator included.
   * @returns the validator, or `null` with the reason the assertion is skipped.
   */
  lookUp(
    schema: IResolvedResponseSchema,
    source: ISchemaValidatorSource,
    cache: Map<string, IResponseValidatorLookup>,
  ): IResponseValidatorLookup {
    let lookup = cache.get(schema.pointer);
    if (lookup === undefined) {
      lookup = source.responseSchema(schema);
      cache.set(schema.pointer, lookup);
    }
    return lookup;
  }

  /**
   * Checks a body with a response schema's validator.
   *
   * @param validator - the schema's validator.
   * @param body - the parsed response body.
   * @returns one line per violation, the first three, such as `at /owner/id: expected string, got 42`; empty when
   *   the body matches.
   */
  validate(validator: IDocumentValidator<JsonValue>, body: JsonValue): readonly string[] {
    if (validator(body)) {
      return [];
    }
    return (validator.errors ?? [])
      .slice(0, maxReportedErrors)
      .map((error) => this.describe(error, body));
  }

  /** The `application/json` schema of a response, `undefined` when it declares none. */
  private mediaSchema(response: IJsonObject): IJsonObject | undefined {
    const content = response.content;
    const media = isJsonObject(content) ? content[jsonMediaType] : undefined;
    const schema = isJsonObject(media) ? media.schema : undefined;
    return isJsonObject(schema) ? schema : undefined;
  }

  /** A response written as `{ $ref: '#/components/responses/X' }` read through, once; a malformed reference reads as no response, so the assertion is skipped. */
  private followReference(spec: IJsonObject, node: JsonValue | undefined): IJsonObject | undefined {
    if (!isJsonObject(node)) {
      return undefined;
    }
    const reference = node.$ref;
    if (typeof reference !== 'string' || !reference.startsWith('#')) {
      return node;
    }
    try {
      const target = this.pointers.readAt(spec, decodeURIComponent(reference.slice(1)));
      return isJsonObject(target) ? target : undefined;
    } catch {
      return undefined;
    }
  }

  /** One Ajv error as a line; a type error names the wrong value. */
  private describe(error: ErrorObject, body: JsonValue): string {
    const location = error.instancePath === '' ? '/' : error.instancePath;
    if (error.keyword === 'type') {
      const actual = this.pointers.readAt(body, error.instancePath);
      return `at ${location}: expected ${String(error.params.type)}, got ${JSON.stringify(actual)}`;
    }
    return `at ${location}: ${error.message ?? error.keyword}`;
  }
}
