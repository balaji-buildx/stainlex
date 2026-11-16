import {
  type IModelDefinition,
  type IResourceModel,
  type ISdkModel,
  WebhookKeyEncoding,
} from '@stainlex/sdk-model';
import {
  type IUnwritableShape,
  type IWrittenResource,
  UnwritableSdkModelException,
  UnwritableShapeKind,
} from '@stainlex/writer-kit';

import { isWritablePythonName } from '../constants/python-identifier.constant.js';
import { pythonPhase3Owner, pythonTarget } from '../constants/python-target.constant.js';
import { resourceScopeRules } from '../constants/unwritable-shape-rules.constant.js';
import { listWrittenWebhookMethods } from '../constants/webhook-method.constant.js';
import type { IShapeSubject } from '../interfaces/i-shape-subject.js';
import type { IWebhookScopeParts } from '../interfaces/i-webhook-scope-parts.js';
import type { IRefusalCheck } from '../interfaces/i-refusal-check.js';

/**
 * Finds the webhook and WebSocket shapes the Python writer does not write (F17, F14; M5 task 416),
 * so each is reported as `Unsupported/NotYetWritten` and the target is not built rather than
 * written without it (P1).
 *
 * @remarks
 * - Webhooks follow lithic-python 0.130.0 (ON-49), the one instance: one verified webhook-unwrap
 *   method on a resource of its own, with a base64 key. Refused, with no instance to write from: a
 *   second method on the resource, an unverified method (no key), a `utf-8` key, a resource that also
 *   has HTTP methods, a second webhooks resource, a webhooks resource with sub-resources (L's has
 *   none; before task 475 they were refused as `sub-resources`), a name that is no snake_case
 *   identifier (L's is `webhooks`, so no pinned SDK shows a webhooks resource renamed; task 476 fix
 *   round), and an event that is neither a declared model nor an object.
 * - An unset `standardwebhooks_extra_name` is refused, naming the key to set, because the default
 *   extra name is UNCONFIRMED (ON-49). ON-49 calls the finding `Config/NotYetHonoured`; a target
 *   writer's only refusal channel is the `Unsupported/NotYetWritten` shape (`ITargetInspection`),
 *   so the key and its owner are named in the shape's description.
 * - A WebSocket method is refused whole, owned by phase 3: the one instance is openai-python's
 *   Realtime file, whose URL, headers and event helpers are vendor-specific and whose generic form
 *   is UNCONFIRMED (part 3 section 3).
 */
export class WebhookScopeService {
  /**
   * @param parts - the layout and the writers whose refusals are reported.
   */
  constructor(private readonly parts: IWebhookScopeParts) {}

  /**
   * Finds the shapes of the top-level resources' webhook-unwrap and WebSocket methods.
   *
   * @param model - the SDK model.
   * @returns the shapes, in resource order, a resource's WebSocket after its webhooks.
   */
  findShapes(model: ISdkModel): IUnwritableShape[] {
    const modelsByName = this.parts.modelFileService.mapModelsByName(model);
    const webhookResources = this.parts.pythonLayoutService.listWebhookResources(model);
    return model.resources
      .filter((resource) => !resource.excludedTargets.includes(pythonTarget))
      .flatMap((resource) => [
        ...this.findWebhookShapes(model, resource, modelsByName, webhookResources),
        ...this.findWebSocketShapes(resource),
      ]);
  }

  /** Refuses what a resource's written webhook-unwrap methods ask that no instance shows. */
  private findWebhookShapes(
    model: ISdkModel,
    resource: IResourceModel,
    modelsByName: ReadonlyMap<string, IModelDefinition>,
    webhookResources: readonly IWrittenResource[],
  ): IUnwritableShape[] {
    const methods = listWrittenWebhookMethods(resource);
    const [method] = methods;
    if (method === undefined) {
      return [];
    }
    const subject = this.toSubject(`resource ${resource.name}`, `resources.${resource.name}`);
    const location = webhookResources.find((candidate) => candidate.resource === resource);
    const reasons: readonly IRefusalCheck[] = [
      { isRefused: location === undefined, reason: 'webhook-unwrap methods beside HTTP methods' },
      { isRefused: methods.length > 1, reason: 'more than one webhook-unwrap method' },
      {
        isRefused: location !== undefined && location !== webhookResources[0],
        reason: 'a second webhooks resource, which would write the same event union module',
      },
      {
        isRefused: resource.subresources.some(
          ({ excludedTargets }) => !excludedTargets.includes(pythonTarget),
        ),
        reason: 'sub-resources in a webhooks resource',
      },
      {
        isRefused: !isWritablePythonName(resource.name),
        reason:
          'a webhooks resource name that is no snake_case Python identifier, which no pinned SDK shows renamed',
      },
      { isRefused: method.key === null, reason: 'a webhook-unwrap method with no key' },
      {
        isRefused: method.key?.encoding === WebhookKeyEncoding.utf8,
        reason: 'a utf-8 webhook key',
      },
      {
        isRefused: model.pythonTarget?.standardwebhooksExtraName === undefined,
        reason:
          'targets.python.options.standardwebhooks_extra_name is not set, and its default is UNCONFIRMED',
      },
    ];
    const shapes = [
      ...(location === undefined
        ? []
        : resourceScopeRules
            .filter((rule) => rule.isRefused(resource))
            .map(({ reason }) => this.toShape(subject, reason))),
      ...reasons
        .filter(({ isRefused }) => isRefused)
        .map(({ reason }) => this.toShape(subject, reason)),
    ];
    if (shapes.length > 0 || location === undefined) {
      return shapes;
    }
    return this.findEventShapes(location, modelsByName, subject);
  }

  /** Says why the event union module cannot be written, when it cannot. */
  private findEventShapes(
    location: IWrittenResource,
    modelsByName: ReadonlyMap<string, IModelDefinition>,
    subject: IShapeSubject,
  ): IUnwritableShape[] {
    try {
      this.parts.webhookFileService.buildEventModules(location, modelsByName);
      return [];
    } catch (error) {
      if (error instanceof UnwritableSdkModelException) {
        return [this.toShape(subject, error.reason)];
      }
      throw error;
    }
  }

  /** Refuses a written WebSocket method: phase 3, to be re-checked on new evidence. */
  private findWebSocketShapes({ name, webSocketMethod }: IResourceModel): IUnwritableShape[] {
    if (webSocketMethod === null || webSocketMethod.excludedTargets.includes(pythonTarget)) {
      return [];
    }
    return [
      this.toShape(
        this.toSubject(
          `websocket method ${name}.${webSocketMethod.name}`,
          webSocketMethod.configKeyPath,
        ),
        'not written yet, no observed Python SDK is a generic instance',
      ),
    ];
  }

  /** A subject only the config makes, located at one key. */
  private toSubject(description: string, configKeyPath: string): IShapeSubject {
    return { description, specPointer: null, configKeyPath };
  }

  /** Describes one refused shape, owned by phase 3. */
  private toShape(subject: IShapeSubject, reason: string): IUnwritableShape {
    return {
      kind: UnwritableShapeKind.notYetWritten,
      specPointer: subject.specPointer,
      configKeyPath: subject.configKeyPath,
      owner: pythonPhase3Owner,
      description: `${subject.description}: ${reason}`,
    };
  }
}
