import { Ajv, type ErrorObject, type Options, type ValidateFunction } from 'ajv';
import { Ajv2020 } from 'ajv/dist/2020.js';
import { type IJsonObject, isJsonObject, type JsonValue } from '@stainlex/config';
import type { ISpecDocument, SpecPointerService } from '@stainlex/openapi';

import { OpenApiSchemaTranslatorService } from './openapi-schema-translator.service.js';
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
  private readonly translator = new OpenApiSchemaTranslatorService();

  /** @param pointers - the one shared pointer service, which reads the spec and the body by JSON pointer. */
  constructor(private readonly pointers: SpecPointerService) {}

  /**
   * Builds the run's one Ajv instance for the spec's OpenAPI version.
   *
   * @remarks
   * An OpenAPI 3.1 spec gets Ajv's 2020-12 build, so its 2020-12 keywords are enforced; a 3.0 spec gets the draft-07
   * build. Both read `nullable` natively (spike 901). Strict mode is off because specs carry OpenAPI-only keywords
   * (`example`, `xml`, `components` on the root) and formats Ajv does not know; every error is collected so a failure
   * can name the first three. `discriminator` is removed by the translator, not enabled here.
   *
   * @param version - the spec's `openapiVersion`.
   * @returns an Ajv instance for `IStepContext.ajv`.
   */
  createAjv(version: ISpecDocument['openapiVersion']): Ajv {
    const options: Options = { strict: false, allErrors: true, logger: false };
    return version === '3.1' ? new Ajv2020(options) : new Ajv(options);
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
   * @param cache - the run's compiled schemas by pointer; a miss is translated for Ajv, compiled and stored.
   * @throws Error when Ajv cannot compile the schema.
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
      validator = ajv.compile(this.translator.translate(schema.schema));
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
