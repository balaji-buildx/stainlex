import type { JsonValue } from '@stainlex/config';
import { RequestEncoding, type IMethodModel } from '@stainlex/sdk-model';

import { CallStepInvalidException } from '../exceptions/call-step-invalid.exception.js';
import type { IBuiltRequest } from '../interfaces/i-built-request.js';
import type { ICallCredentials } from '../interfaces/i-call-credentials.js';
import type { IEncodedBody } from '../interfaces/i-encoded-body.js';
import type { IMonitorApiModel } from '../interfaces/i-monitor-api-model.js';
import type { IPlacedArguments } from '../interfaces/i-placed-arguments.js';
import type { IStepContext } from '../interfaces/i-step-context.js';
import { OperationArgumentService } from './operation-argument.service.js';
import { OperationCredentialService } from './operation-credential.service.js';
import { OperationLookupService } from './operation-lookup.service.js';
import { TemplateResolverService } from './template-resolver.service.js';

const contentTypeHeader = 'content-type';

/**
 * Turns a `call` step into the one HTTP request to send, from the SDK model's method, parameters and security
 * (F48, appendix A.2), so a check uses the SDK's names instead of raw URLs.
 */
export class OperationRequestService {
  constructor(
    private readonly lookup: OperationLookupService = new OperationLookupService(),
    private readonly placement: OperationArgumentService = new OperationArgumentService(),
    private readonly credentials: OperationCredentialService = new OperationCredentialService(),
    private readonly templates: TemplateResolverService = new TemplateResolverService(),
  ) {}

  /**
   * Builds one request.
   *
   * @remarks
   * The URL is `{{baseUrl}}` and the method's path with each `{name}` percent-encoded. Headers are the
   * identifying defaults, the environment's, then the credentials, then the step's header arguments, names lower case. A name no source
   * holds, in an argument, a header or a credential, stops the build. Synchronous: only `json`, `formUrlEncoded` and
   * `text` bodies are sent, none of which is read asynchronously.
   *
   * @param call - the operation, such as `cards.retrieve`.
   * @param args - the `with` arguments, by the SDK's parameter names; string values are templates.
   * @param apiModel - the SDK model.
   * @param context - the variables, base URL, environment headers and default timeout.
   * @returns the request, or the unresolved names and no request.
   * @throws OperationUnknownException when the model has no such operation.
   * @throws CallStepInvalidException when an argument fits no parameter, or the body or credential cannot be sent.
   */
  build(
    call: string,
    args: Readonly<Record<string, JsonValue>>,
    apiModel: IMonitorApiModel,
    context: IStepContext,
  ): IBuiltRequest {
    const method = this.lookup.requireMethod(apiModel.model, call);
    const unresolved: string[] = [];
    const placed = this.placement.place(
      call,
      method,
      this.resolveArguments(args, context, unresolved),
    );
    const auth = this.credentials.apply(call, method, apiModel.model, context.scope);
    unresolved.push(...auth.unresolvedNames);
    const body = this.encodeBody(call, method, placed);
    const headers = this.buildHeaders(
      this.resolveEnvironmentHeaders(context, unresolved),
      auth,
      placed,
      body,
    );
    if (context.baseUrl === null) {
      unresolved.push('baseUrl');
    }
    if (unresolved.length > 0) {
      return { request: null, unresolvedNames: [...new Set(unresolved)] };
    }
    const query = new URLSearchParams([...Object.entries(auth.query), ...placed.query]);
    return {
      request: {
        method: method.httpMethod.toUpperCase(),
        url: this.buildUrl(context.baseUrl ?? '', method, placed, query),
        headers,
        body: body.bytes,
        timeoutMs: context.defaultTimeoutMs,
        allowedHosts: context.allowedHosts,
      },
      unresolvedNames: [],
    };
  }

  /** Resolves every template in the `with` arguments, recording the names no source held. */
  private resolveArguments(
    args: Readonly<Record<string, JsonValue>>,
    context: IStepContext,
    unresolved: string[],
  ): Map<string, JsonValue> {
    const resolved = new Map<string, JsonValue>();
    for (const [name, value] of Object.entries(args)) {
      const result = this.templates.resolveJson(value, context.scope);
      unresolved.push(...result.unresolvedNames);
      resolved.set(name, result.value);
    }
    return resolved;
  }

  /** The base URL, the path with its parameters encoded, then the query. */
  private buildUrl(
    baseUrl: string,
    method: IMethodModel,
    placed: IPlacedArguments,
    query: URLSearchParams,
  ): string {
    const path = method.path.replace(/\{([^}]+)\}/g, (_, name: string) =>
      encodeURIComponent(placed.path[name] ?? ''),
    );
    const target = `${baseUrl.replace(/\/+$/, '')}${path}`;
    return query.size === 0 ? target : `${target}?${query.toString()}`;
  }

  /** The identifying defaults, then the environment's headers with every template resolved, names lower case. */
  private resolveEnvironmentHeaders(
    context: IStepContext,
    unresolved: string[],
  ): Record<string, string> {
    const headers: Record<string, string> = { ...context.defaultHeaders };
    for (const [name, value] of Object.entries(context.environmentHeaders)) {
      const resolved = this.templates.resolve(value, context.scope);
      unresolved.push(...resolved.unresolvedNames);
      headers[name.toLowerCase()] = resolved.text;
    }
    return headers;
  }

  /**
   * The environment's headers (over the identifying defaults), then the credentials', then the step's; the cookies and the body's content type,
   * unless the step's headers name one.
   */
  private buildHeaders(
    environmentHeaders: Record<string, string>,
    auth: ICallCredentials,
    placed: IPlacedArguments,
    body: IEncodedBody,
  ): Record<string, string> {
    const headers = {
      ...environmentHeaders,
      ...auth.headers,
      ...placed.headers,
    };
    if (body.contentType !== null && !(contentTypeHeader in headers)) {
      headers[contentTypeHeader] = body.contentType;
    }
    const cookies = Object.entries({ ...auth.cookies, ...placed.cookies });
    if (cookies.length > 0) {
      headers.cookie = cookies.map(([name, value]) => `${name}=${value}`).join('; ');
    }
    return headers;
  }

  /** The body the method takes; none when the method takes none, or it is optional and nothing is given. */
  private encodeBody(call: string, method: IMethodModel, placed: IPlacedArguments): IEncodedBody {
    const isGiven = Object.keys(placed.body).length > 0 || placed.wholeBody !== undefined;
    if (method.requestEncoding === null && isGiven) {
      throw new CallStepInvalidException(call, 'the operation takes no body');
    }
    if (method.requestEncoding === null || (!isGiven && !method.isRequestBodyRequired)) {
      return { bytes: null, contentType: null };
    }
    return this.encodeByEncoding(call, method.requestEncoding, method.requestMediaType, placed);
  }

  /** Encodes the body as `json`, `formUrlEncoded` or `text`; the monitor sends no other. */
  private encodeByEncoding(
    call: string,
    encoding: RequestEncoding,
    contentType: string | null,
    placed: IPlacedArguments,
  ): IEncodedBody {
    if (encoding === RequestEncoding.json) {
      return this.encodeText(JSON.stringify(placed.wholeBody ?? placed.body), contentType);
    }
    if (encoding === RequestEncoding.formUrlEncoded) {
      const fields = Object.entries(placed.body).map(([name, value]): [string, string] => [
        name,
        typeof value === 'string' ? value : JSON.stringify(value),
      ]);
      return this.encodeText(new URLSearchParams(fields).toString(), contentType);
    }
    if (encoding === RequestEncoding.text && typeof placed.wholeBody === 'string') {
      return this.encodeText(placed.wholeBody, contentType);
    }
    throw new CallStepInvalidException(call, `the monitor cannot send a ${encoding} body`);
  }

  /** UTF-8 bytes of a text. */
  private encodeText(text: string, contentType: string | null): IEncodedBody {
    return { bytes: new TextEncoder().encode(text), contentType };
  }
}
