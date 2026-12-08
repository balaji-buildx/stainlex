import type { IWebhookClassSource } from '../interfaces/i-webhook-class-source.js';
import {
  parsedWebhookEventName,
  webhookParameterNames,
} from '../constants/webhook-method.constant.js';

const { payload, headers, secret } = webhookParameterNames;

/** The call that verifies the arguments, by keyword. */
const verifyCall = `        self.verify_signature(${payload}=${payload}, ${headers}=${headers}, ${secret}=${secret})`;

/**
 * Writes one webhooks resource class, sync and async alike: the four methods of lithic-python's
 * `Webhooks` (`L resources/webhooks.py:22-85@a345491`). `WebhookFileService` documents what is
 * observed and what is UNCONFIRMED about them.
 */
export class WebhookClassRenderService {
  /**
   * One resource class: the four methods, each after a blank line.
   *
   * @param className - the class's name.
   * @param base - the resource base class it extends.
   * @param source - what the methods are written from.
   * @returns the class's lines.
   */
  renderClass(className: string, base: string, source: IWebhookClassSource): string[] {
    return [
      `class ${className}(${base}):`,
      ...this.renderUnwrap(source),
      '',
      ...this.renderVerifySignature(source),
      '',
      ...this.renderParse(),
      '',
      ...this.renderParseUnsafe(),
    ];
  }

  /** `<name>`: verifies, then returns the payload parsed as JSON, untyped. */
  private renderUnwrap(source: IWebhookClassSource): string[] {
    return [
      `    def ${source.unwrapName}(`,
      '        self,',
      `        ${payload}: str | bytes,`,
      `        ${headers}: HeadersLike,`,
      '        *,',
      `        ${secret}: str | None = None,`,
      '    ) -> object:',
      `        """Validates that the given payload was sent by ${source.clientName} and parses the payload."""`,
      verifyCall,
      `        return json.loads(${payload})`,
    ];
  }

  /** `verify_signature`: the key, the three headers, then `standardwebhooks`. */
  private renderVerifySignature(source: IWebhookClassSource): string[] {
    const missingKey = `Cannot verify a webhook without a secret on either the client's ${source.secretOption} or passed in as an argument`;
    return [
      '    def verify_signature(',
      '        self,',
      `        ${payload}: str | bytes,`,
      `        ${headers}: HeadersLike,`,
      '        *,',
      `        ${secret}: str | None = None,`,
      '    ) -> None:',
      `        """Verifies that the given payload was sent by ${source.clientName}."""`,
      '        try:',
      '            from standardwebhooks import Webhook',
      '        except ImportError as exc:',
      `            raise ${source.errorClass}(${JSON.stringify(`You need to install \`${source.install}\` to use this method`)}) from exc`,
      '',
      `        if ${secret} is None:`,
      `            ${secret} = self._client.${source.secretOption}`,
      `            if ${secret} is None:`,
      `                raise ValueError(${JSON.stringify(missingKey)})`,
      '',
      `        ${headers} = {`,
      `            "webhook-id": get_required_header(${headers}, "webhook-id"),`,
      `            "webhook-timestamp": get_required_header(${headers}, "webhook-timestamp"),`,
      `            "webhook-signature": get_required_header(${headers}, "webhook-signature"),`,
      '        }',
      `        Webhook(${secret}).verify(${payload}, ${headers})`,
    ];
  }

  /** `parse`: verifies, then builds the event union. */
  private renderParse(): string[] {
    return [
      '    def parse(',
      '        self,',
      `        ${payload}: str,`,
      '        *,',
      `        ${headers}: Mapping[str, str],`,
      `        ${secret}: str | bytes | None = None,`,
      `    ) -> ${parsedWebhookEventName}:`,
      `        ${secret} = ${secret}.decode("utf-8") if isinstance(${secret}, bytes) else ${secret}`,
      verifyCall,
      '        return cast(',
      `            ${parsedWebhookEventName},`,
      '            construct_type(',
      `                type_=${parsedWebhookEventName},`,
      `                value=json.loads(${payload}),`,
      '            ),',
      '        )',
    ];
  }

  /** `parse_unsafe`: builds the event union without verifying. */
  private renderParseUnsafe(): string[] {
    return [
      `    def parse_unsafe(self, ${payload}: str) -> ${parsedWebhookEventName}:`,
      '        return cast(',
      `            ${parsedWebhookEventName},`,
      '            construct_type(',
      `                type_=${parsedWebhookEventName},`,
      `                value=json.loads(${payload}),`,
      '            ),',
      '        )',
    ];
  }
}
