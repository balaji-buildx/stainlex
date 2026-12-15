import type {
  ICasingModel,
  IClientOptionModel,
  IWebhookUnwrapMethodModel,
  IWebSocketMethodModel,
  ModelNamingService,
} from '@stainlex/sdk-model';

import type { IWebSocketNames } from '../interfaces/i-web-socket-names.js';
import { LiteralTypeService } from './literal-type.service.js';

/** The suffix of every security scheme's credential helper on the client base (ruling OD-5). */
const authHelperSuffix = 'Auth';

/** The suffix of a declared model's request form, as CF writes it (`EveryoneRuleParam`; TS-2). */
const paramVariantSuffix = 'Param';

/** Splits a config or wire name into words: snake_case, kebab-case, dots or spaces. */
const wordSeparatorPattern = /[^A-Za-z0-9]+/;

/**
 * A lower-case letter or digit followed by a capital: a camelCase hump in a wire name, split before
 * the SDK model's namer cases the name, as the Go writer splits it (`GoNamingService`).
 */
const camelHumpPattern = /([a-z0-9])([A-Z])/g;

/** A name usable as a bare TypeScript property key or identifier. */
const identifierPattern = /^[A-Za-z_$][A-Za-z0-9_$]*$/;

/**
 * Cases the SDK model's snake_case names in TypeScript's idiom, the way Stainless SDKs spell them.
 *
 * @remarks
 * The SDK model leaves resource, method, option and parameter names in their config or wire spelling
 * for each target writer to case (F7), with the SDK model's casing: `custom_casings` overrides,
 * then initialisms, upper-cased everywhere except as the first word of a camelCase name
 * (`account_id` is `accountID`, `api_key` is `apiKey`). The word casing itself is the SDK model's
 * `ModelNamingService`, so type names and these names never disagree.
 */
export class TypeScriptNamingService {
  /** Writes a quoted property key as a single-quoted string literal. */
  private readonly literalTypeService = new LiteralTypeService();

  /**
   * @param modelNamingService - cases words with the SDK model's casing.
   */
  constructor(private readonly modelNamingService: ModelNamingService) {}

  /**
   * Cases a name for a variable, method, argument or client property.
   *
   * @param name - a snake_case name, for example `account_id`.
   * @param casing - the SDK model's casing.
   * @returns the camelCase name: `accountID`.
   */
  toCamelCase(name: string, casing: ICasingModel): string {
    return this.modelNamingService.toCamelCase(name, casing);
  }

  /**
   * Cases a parameter's name for a positional argument or a local: its SDK name camelCased, with a
   * camelCase wire name split at its humps first, so its initialisms are upper-cased as a snake_case
   * name's are.
   *
   * @param name - a snake_case or camelCase name, for example `account_id` or `snapshotId`.
   * @param casing - the SDK model's casing.
   * @returns the camelCase name: `accountID`; `snapshotId` is `snapshotID` (hypeman-ts
   *   `src/resources/snapshots.ts:35@22f83f9`, `instances/volumes.ts:22`). The shared namer is not
   *   changed, so no other target's names move.
   */
  toParameterName(name: string, casing: ICasingModel): string {
    return this.toCamelCase(name.replace(camelHumpPattern, '$1_$2'), casing);
  }

  /**
   * Cases a client option's name, for the options object and the client property.
   *
   * @param option - the client option.
   * @param casing - the SDK model's casing.
   * @returns the camelCase name: `apiKey` for `api_key`.
   */
  toOptionName(option: IClientOptionModel, casing: ICasingModel): string {
    return this.toCamelCase(option.name, casing);
  }

  /**
   * Names a security scheme's credential helper on the client base, after the reference SDK's
   * `apiKeyAuth` and `bearerAuth` (ruling OD-5): the scheme name camelCased, with `Auth` appended
   * unless it already ends in `Auth`. That keeps `api_key`'s helper off the option `apiKey`; an option
   * or another scheme that still takes a helper's name is refused by `ClientMemberShapeService`.
   *
   * @param schemeName - the security scheme's name, for example `api_key` or `BearerAuth`.
   * @param casing - the SDK model's casing.
   * @returns the helper's name: `apiKeyAuth` for `api_key`, `bearerAuth` for `BearerAuth`.
   */
  toAuthHelperName(schemeName: string, casing: ICasingModel): string {
    const name = this.toCamelCase(schemeName, casing);
    return name.endsWith(authHelperSuffix) ? name : `${name}${authHelperSuffix}`;
  }

  /**
   * Names a security scheme's key in a method's `__security` and in the client's `#selectHelpers`
   * table (protocol X2, M2-Q16): the scheme name camelCased, with no `Auth` appended, since the key
   * routes a request to its credentials and is not a member (ruling OD-5). Both writers name the
   * key here, so the key a method writes is always one the client looks up.
   *
   * @param schemeName - the security scheme's name, for example `api_key` or `BearerAuth`.
   * @param casing - the SDK model's casing.
   * @returns the key as an object-literal key, quoted only when it must be: `apiKey` for `api_key`.
   */
  toSecurityRequirementKey(schemeName: string, casing: ICasingModel): string {
    return this.toPropertyKey(this.toCamelCase(schemeName, casing));
  }

  /**
   * Cases a name for a class.
   *
   * @param name - a snake_case name, for example `account_holders`.
   * @param casing - the SDK model's casing.
   * @returns the PascalCase name: `AccountHolders`.
   */
  toPascalCase(name: string, casing: ICasingModel): string {
    return this.modelNamingService.toPascalCase(name, casing);
  }

  /**
   * Names the alias of a paginated method's page, declared beside its models (F13).
   *
   * @param itemName - the PascalCase name of the item's type, for example `ModelInfo`.
   * @param schemeName - the pagination scheme's config name, which names the page class.
   * @param casing - the SDK model's casing.
   * @returns the alias name: `ModelInfosPage`, or `DisputeV2sCursorPage` for the `cursor_page` scheme.
   */
  toPageAliasName(itemName: string, schemeName: string, casing: ICasingModel): string {
    return this.modelNamingService.resolvePageAliasName(itemName, schemeName, casing);
  }

  /**
   * Names the request form of a declared model used on both sides of the wire (TS-2, M2-Q40 as
   * changed by OD-6): the model's name and `Param`, as the published Cloudflare SDK pairs them
   * (`EveryoneRule` and `EveryoneRuleParam`, CF `zero-trust/access/applications/policies.ts`).
   *
   * @param modelName - the declared model's PascalCase name, for example `EveryoneRule`.
   * @returns the Param name: `EveryoneRuleParam`.
   */
  toParamVariantName(modelName: string): string {
    return `${modelName}${paramVariantSuffix}`;
  }

  /**
   * Names one resource's WebSocket classes and the event and query types they use (F14).
   *
   * @param resourceClassName - the resource's class name, for example `Realtime`.
   * @param method - its websocket method, which names the query type and says whether it has one.
   * @param casing - the SDK model's casing.
   * @returns the names: `RealtimeWS` and `RealtimeWebSocket` as MB-8 pins them; `RealtimeClientEvent`,
   *   `RealtimeServerEvent` and `RealtimeConnectParams`, which no Stainless output was found to
   *   show (UNCONFIRMED, D38).
   */
  toWebSocketNames(
    resourceClassName: string,
    method: IWebSocketMethodModel,
    casing: ICasingModel,
  ): IWebSocketNames {
    return {
      nodeClassName: `${resourceClassName}WS`,
      browserClassName: `${resourceClassName}WebSocket`,
      clientEventTypeName: `${resourceClassName}ClientEvent`,
      serverEventTypeName: `${resourceClassName}ServerEvent`,
      queryTypeName:
        method.query === null
          ? null
          : `${resourceClassName}${this.toPascalCase(method.name, casing)}Params`,
    };
  }

  /**
   * Names the event union a webhook-unwrap method returns (F17).
   *
   * @param resourceClassName - the resource's class name, for example `Webhooks`.
   * @param method - the webhook-unwrap method, whose name the type carries.
   * @param casing - the SDK model's casing.
   * @returns `<Resource><Method>Event`, for example `WebhooksUnwrapEvent`. The reference SDKs name
   *   theirs differently (lithic's `ParsedWebhookEvent`), and no rule for it was found, so this is
   *   a stainlex choice in the websocket types' family (UNCONFIRMED, D38).
   */
  toWebhookEventTypeName(
    resourceClassName: string,
    method: IWebhookUnwrapMethodModel,
    casing: ICasingModel,
  ): string {
    return `${resourceClassName}${this.toPascalCase(method.name, casing)}Event`;
  }

  /**
   * Names the file a resource is written to, without its extension.
   *
   * @param name - a snake_case resource name, for example `account_holders`.
   * @returns the kebab-case file name: `account-holders`.
   */
  toFileName(name: string): string {
    return this.splitWords(name)
      .map((word) => word.toLowerCase())
      .join('-');
  }

  /**
   * Spells a name as words for prose, such as a placeholder value in an error message.
   *
   * @param name - a snake_case name, for example `api_key`.
   * @param casing - the SDK model's casing.
   * @returns the words, capitalised: `API Key`.
   */
  toTitleWords(name: string, casing: ICasingModel): string {
    return this.modelNamingService.toCapitalWords(name, casing);
  }

  /**
   * Writes a wire name as a property key, quoting it only when it is not a valid identifier.
   *
   * @param wireName - the name on the wire, for example `account_id` or `x-request-id`.
   * @returns the key as it appears in an interface: `account_id`, `'x-request-id'`.
   * @remarks
   * Model and params properties keep their wire casing in TypeScript (F21, idioms). A quoted key is
   * written by `LiteralTypeService.renderLiteral`, the one string renderer, so a backslash, a quote or
   * a line break in a spec's wire name cannot end the literal and write code into the SDK.
   */
  toPropertyKey(wireName: string): string {
    return identifierPattern.test(wireName)
      ? wireName
      : this.literalTypeService.renderLiteral(wireName);
  }

  /**
   * Splits a name into its non-empty words.
   */
  private splitWords(name: string): string[] {
    return name.split(wordSeparatorPattern).filter((word) => word !== '');
  }
}
