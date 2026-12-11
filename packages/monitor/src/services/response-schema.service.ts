import { Ajv, type ErrorObject, type ValidateFunction } from 'ajv';
import { type IJsonObject, isJsonObject, type JsonValue } from '@stainlex/config';
import { SpecPointerService } from '@stainlex/openapi';

import type { IMonitorApiModel } from '../interfaces/i-monitor-api-model.js';
import type { IOperationReference } from '../interfaces/i-operation-reference.js';
import type { IResolvedResponseSchema } from '../interfaces/i-resolved-response-schema.js';

/** The most Ajv errors a failure text names (appendix A.6). */
const maxReportedErrors = 3;

/** The media type whose schema is read. */
const jsonMediaType = 'application/json';

/**
 * Finds an operation's response schema in the raw spec and checks a response body against it (appendix A.6).
 *
 * @remarks
 * Stateless: the run's Ajv instance and its compiled-schema cache are passed in from the run context.
 */
export class ResponseSchemaService {
  private readonly pointers = new SpecPointerService();

  /**
   * Builds the run's one Ajv instance.
   *
   * @remarks
   * Spike 901: Ajv reads OpenAPI 3.0 `nullable` and 3.1 `type: [T, "null"]` natively, and needs `discriminator: true`
   * for `discriminator`. Strict mode is off because specs carry OpenAPI-only keywords (`example`, `xml`, `components`
   * on the root) and formats Ajv does not know; every error is collected so a failure can name the first three.
   *
   * @returns an Ajv instance for `IStepContext.ajv`.
   */
  createAjv(): Ajv {
    return new Ajv({ strict: false, discriminator: true, allErrors: true, logger: false });
  }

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
    };
  }

  /**
   * Checks a body against a resolved schema.
   *
   * @param schema - the resolved schema.
   * @param body - the parsed response body.
   * @param ajv - the run's Ajv instance.
   * @param cache - the run's compiled schemas by pointer; a miss is compiled and stored.
   * @returns one line per violation, the first three, such as `at /owner/id: expected string, got 42`; empty when
   *   the body matches.
   */
  validate(
    schema: IResolvedResponseSchema,
    body: JsonValue,
    ajv: Ajv,
    cache: Map<string, ValidateFunction>,
  ): readonly string[] {
    let validator = cache.get(schema.pointer);
    if (validator === undefined) {
      validator = ajv.compile(schema.schema);
      cache.set(schema.pointer, validator);
    }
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

  /** A response written as `{ $ref: '#/components/responses/X' }` read through, once. */
  private followReference(spec: IJsonObject, node: JsonValue | undefined): IJsonObject | undefined {
    if (!isJsonObject(node)) {
      return undefined;
    }
    const reference = node.$ref;
    if (typeof reference !== 'string' || !reference.startsWith('#')) {
      return node;
    }
    const target = this.pointers.readAt(spec, decodeURIComponent(reference.slice(1)));
    return isJsonObject(target) ? target : undefined;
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
