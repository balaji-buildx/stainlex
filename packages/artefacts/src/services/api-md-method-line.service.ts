import type { IMethodModel, ISdkModel, IWebhookUnwrapMethodModel } from '@stainlex/sdk-model';
import type { ILanguageProfile, IWrittenResource } from '@stainlex/writer-kit';

/**
 * Writes the method entries of `api.md`: the call as the generated SDK writes it, linked to the file
 * that holds it (F34).
 *
 * @remarks
 * Every name is the one the target's writer writes: the resource path, method and argument names
 * and the return types all come from its language profile, so a line never names a member the SDK
 * lacks. The format is that of `api.md` in `@anthropic-ai/sdk` 0.85.0 (pinned
 * in the parity cache); what it shows no example of is marked UNCONFIRMED below.
 */
export class ApiMdMethodLineService {
  /**
   * @param languageProfile - the target's rules: names methods, arguments and pages, lists the
   *   methods the SDK writes and says how each resolves.
   */
  constructor(private readonly languageProfile: ILanguageProfile) {}

  /**
   * Lists a resource's entries: its documented HTTP methods in config order, then its webhook
   * methods.
   *
   * @param owner - the client path to the methods, for example `client.messages.batches`.
   * @param filePath - the file the methods are written in.
   * @param methods - the resource's, or the client's, methods.
   * @param model - the SDK model.
   * @returns the lines. A `document: false` method, or one the target does not write, has none.
   */
  listMethodLines(
    owner: string,
    filePath: string,
    methods: readonly IMethodModel[],
    model: ISdkModel,
  ): string[] {
    return this.languageProfile
      .listWrittenMethods(methods)
      .filter(({ isDocumented }) => isDocumented)
      .map((method) => this.buildMethodLine(owner, filePath, method, model));
  }

  /**
   * Lists a written resource's entries: its documented HTTP methods in config order, then its
   * webhook-unwrap methods.
   *
   * @param location - a written resource.
   * @param model - the SDK model.
   * @returns the lines.
   */
  listLocationLines(location: IWrittenResource, model: ISdkModel): string[] {
    const owner = ['client', ...location.propertyPath].join('.');
    return [
      ...this.listMethodLines(owner, location.filePath, location.resource.methods, model),
      ...this.languageProfile
        .listWrittenWebhookMethods(location.resource)
        .map((method) => this.buildWebhookLine(owner, location, method, model)),
    ];
  }

  /**
   * Writes the entry of a webhook-unwrap method. It has no endpoint, so no `title`.
   *
   * @param owner - the client path to the method.
   * @param location - the resource that holds it, which names the event union and the file.
   * @param method - the webhook-unwrap method.
   * @param model - the SDK model, whose casing names the method.
   * @returns the line. A verified method takes the headers and an optional secret, an unverified
   *   one only the body, as the writer declares them (UNCONFIRMED: Stainless's own webhook line).
   */
  private buildWebhookLine(
    owner: string,
    location: IWrittenResource,
    method: IWebhookUnwrapMethodModel,
    model: ISdkModel,
  ): string {
    const name = this.languageProfile.toMemberName(method.name, model.casing);
    const eventTypeName = this.languageProfile.toWebhookEventTypeName(
      location.className,
      method,
      model.casing,
    );
    const args = method.key === null ? 'body' : 'body, { headers, secret? }';
    return `- <code>${owner}.${this.buildLink(location.filePath, name)}(${args}) -> ${eventTypeName}</code>`;
  }

  /**
   * Writes the entry of one HTTP method through the target profile: the call, linked to the file
   * that holds it, and what it resolves to.
   *
   * @param owner - the client path to the method, for example `client.messages.batches`.
   * @param filePath - the file the method is written in.
   * @param method - the method.
   * @param model - the SDK model.
   * @returns the line.
   */
  private buildMethodLine(
    owner: string,
    filePath: string,
    method: IMethodModel,
    model: ISdkModel,
  ): string {
    return this.languageProfile.renderApiMdMethodLine(
      method,
      { clientPath: owner, filePath },
      model,
    );
  }

  /**
   * Writes the anchor that links a member to the file that holds it.
   *
   * @param filePath - the file, relative to the SDK's root.
   * @param text - the member's name.
   * @returns the anchor.
   */
  private buildLink(filePath: string, text: string): string {
    return `<a href="./${filePath}">${text}</a>`;
  }
}
