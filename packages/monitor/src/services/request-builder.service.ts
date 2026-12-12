import type { IBuiltRequest } from '../interfaces/i-built-request.js';
import type { IEncodedBody } from '../interfaces/i-encoded-body.js';
import type { IMonitorMultipartPartConfig } from '../interfaces/i-monitor-multipart-part-config.js';
import type { IMonitorRequestConfig } from '../interfaces/i-monitor-request-config.js';
import type { IStepContext } from '../interfaces/i-step-context.js';
import { TemplateResolverService } from './template-resolver.service.js';

/** Resolves one templated text, recording the names no source held. */
type ResolveText = (text: string) => string;

const jsonContentType = 'application/json';
/** The content type of a URL-encoded form body; the script view splits such a body into `form` (task 959). */
export const formContentType = 'application/x-www-form-urlencoded';
const contentTypeHeader = 'content-type';
/** The header `basicAuth` sets, lower case as every header is sent. */
const authorizationHeader = 'authorization';

/**
 * Turns a `request` step into the one HTTP request to send (F48, design §5): the URL, query, headers and body,
 * every `{{name}}` resolved. A name no source holds stops the build, so nothing is sent with a placeholder in it.
 */
export class RequestBuilderService {
  constructor(
    private readonly templates: TemplateResolverService = new TemplateResolverService(),
  ) {}

  /**
   * Builds one request.
   *
   * @remarks
   * The URL is `url`, else `{{baseUrl}}` and `path` joined with one slash. Headers are the identifying defaults, the
   * environment's, the `basicAuth` header, then the step's, names compared without case (sent lower case). `json` and `form` set their content type unless the
   * step names one; `multipart` always uses the boundary `FormData` picks; `text` is sent as given. The timeout is
   * the context's default; the executor applies the step's own.
   *
   * @param step - the request as written.
   * @param context - the variables, base URL, environment headers and default timeout.
   * @returns the request, or the unresolved names and no request.
   */
  async build(step: IMonitorRequestConfig, context: IStepContext): Promise<IBuiltRequest> {
    const unresolved: string[] = [];
    const resolve: ResolveText = (text) => {
      const resolved = this.templates.resolve(text, context.scope);
      unresolved.push(...resolved.unresolvedNames);
      return resolved.text;
    };
    const url = this.buildUrl(step, context, resolve, unresolved);
    const headers = this.mergeHeaders(context, step, resolve);
    const body = await this.encodeBody(step, context, resolve, unresolved);
    if (
      body.contentType !== null &&
      (step.multipart !== undefined || !(contentTypeHeader in headers))
    ) {
      headers[contentTypeHeader] = body.contentType;
    }
    if (unresolved.length > 0) {
      return { request: null, unresolvedNames: [...new Set(unresolved)] };
    }
    return {
      request: {
        method: step.method.toUpperCase(),
        url,
        headers,
        body: body.bytes,
        timeoutMs: context.defaultTimeoutMs,
        allowedHosts: context.allowedHosts,
      },
      unresolvedNames: [],
    };
  }

  /** `url`, or the base URL and `path` joined without a double slash; then the encoded `query`. */
  private buildUrl(
    step: IMonitorRequestConfig,
    context: IStepContext,
    resolve: ResolveText,
    unresolved: string[],
  ): string {
    let target = '';
    if (step.url !== undefined) {
      target = resolve(step.url);
    } else if (context.baseUrl === null) {
      unresolved.push('baseUrl');
    } else {
      target = `${context.baseUrl.replace(/\/+$/, '')}/${resolve(step.path ?? '').replace(/^\/+/, '')}`;
    }
    if (step.query === undefined || Object.keys(step.query).length === 0) {
      return target;
    }
    const query = new URLSearchParams(
      Object.entries(step.query).map(([name, value]): [string, string] => [name, resolve(value)]),
    );
    return `${target}${target.includes('?') ? '&' : '?'}${query.toString()}`;
  }

  /**
   * The identifying defaults, then the environment's headers, then the `basicAuth` header, then the step's, each name
   * lower case so a later one replaces an earlier one.
   */
  private mergeHeaders(
    context: IStepContext,
    step: IMonitorRequestConfig,
    resolve: ResolveText,
  ): Record<string, string> {
    const headers: Record<string, string> = {};
    const sources = [
      context.defaultHeaders,
      context.environmentHeaders,
      this.buildBasicAuthHeader(step, resolve),
      step.headers ?? {},
    ];
    for (const source of sources) {
      for (const [name, value] of Object.entries(source)) {
        headers[name.toLowerCase()] = resolve(value);
      }
    }
    return headers;
  }

  /**
   * `authorization: Basic` and the base64 of the UTF-8 `username:password`, both resolved; none without `basicAuth`.
   * The value holds no template, so resolving it again in {@link mergeHeaders} leaves it as it is.
   */
  private buildBasicAuthHeader(
    step: IMonitorRequestConfig,
    resolve: ResolveText,
  ): Record<string, string> {
    if (step.basicAuth === undefined) {
      return {};
    }
    const credential = `${resolve(step.basicAuth.username)}:${resolve(step.basicAuth.password)}`;
    const bytes = new TextEncoder().encode(credential);
    return { [authorizationHeader]: `Basic ${btoa(String.fromCharCode(...bytes))}` };
  }

  /** The body the step names, encoded; none for a step with no body field. */
  private async encodeBody(
    step: IMonitorRequestConfig,
    context: IStepContext,
    resolve: ResolveText,
    unresolved: string[],
  ): Promise<IEncodedBody> {
    if (step.json !== undefined) {
      const resolved = this.templates.resolveJson(step.json, context.scope);
      unresolved.push(...resolved.unresolvedNames);
      return this.encodeText(JSON.stringify(resolved.value), jsonContentType);
    }
    if (step.form !== undefined) {
      const form = new URLSearchParams(
        Object.entries(step.form).map(([name, value]): [string, string] => [name, resolve(value)]),
      );
      return this.encodeText(form.toString(), formContentType);
    }
    if (step.multipart !== undefined) {
      return this.encodeMultipart(step.multipart, resolve);
    }
    return step.text === undefined
      ? { bytes: null, contentType: null }
      : this.encodeText(resolve(step.text), null);
  }

  /** UTF-8 bytes of a text. */
  private encodeText(text: string, contentType: string | null): IEncodedBody {
    return { bytes: new TextEncoder().encode(text), contentType };
  }

  /** A `FormData` body; a part with a `fileName` is a file part, typed by its `contentType`. */
  private async encodeMultipart(
    parts: IMonitorMultipartPartConfig[],
    resolve: ResolveText,
  ): Promise<IEncodedBody> {
    const form = new FormData();
    for (const part of parts) {
      const value = resolve(part.value);
      if (part.fileName === undefined) {
        form.append(part.name, value);
      } else {
        form.append(part.name, new Blob([value], { type: part.contentType ?? '' }), part.fileName);
      }
    }
    const encoded = new Response(form);
    return {
      bytes: new Uint8Array(await encoded.arrayBuffer()),
      contentType: encoded.headers.get(contentTypeHeader),
    };
  }
}
