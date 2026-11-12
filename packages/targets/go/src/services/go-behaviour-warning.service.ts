import {
  type IClientModel,
  type IClientOptionModel,
  type IResourceModel,
  type ISdkModel,
  retryDefaults,
  timeoutDefaultMs,
} from '@stainlex/sdk-model';
import type { ITargetWarning } from '@stainlex/writer-kit';

import {
  goShapeOwner,
  listWrittenMethods,
  listWrittenResources,
} from '../constants/go-written-scope.constant.js';

/** The catalogued Warning a behaviour the skeleton does not write raises (F4; M4 task 326). */
const behaviourNotWrittenCode = 'Unsupported/BehaviourNotWritten';

/**
 * Lists the client behaviours the SDK model asks for that the Go skeleton does not write yet, each
 * as an `Unsupported/BehaviourNotWritten` Warning, so none is dropped silently (P1) while the SDK is
 * still built.
 *
 * @remarks
 * Each is a behaviour of a request the SDK sends, not part of its API: an option's transport,
 * default and server variable, an environment beyond the first, the idempotency header, default
 * headers, request defaults, a non-default timeout or retry policy, omitted Stainless headers, and
 * deprecations. How a Go SDK writes each is F23's M5 work. The Go runtime's own defaults already match
 * F12's retry policy (H:internal/requestconfig/requestconfig.go@8dd4897) and Go sets no timeout
 * (F23, settled 2026-11-10), so only a configured value warns.
 */
export class GoBehaviourWarningService {
  /**
   * Lists the warnings in model order: the client, then each written resource and its methods.
   *
   * @param model - the SDK model.
   * @returns the warnings, each once.
   */
  listWarnings(model: ISdkModel): ITargetWarning[] {
    return [
      ...this.listClientWarnings(model.client),
      ...listWrittenResources(model.resources).flatMap((resource) =>
        this.listResourceWarnings(resource),
      ),
    ];
  }

  /** The client's options, environments, headers and request policy. */
  private listClientWarnings(client: IClientModel): ITargetWarning[] {
    const descriptions = [
      ...client.options.flatMap((option) => this.describeOptionBehaviours(option)),
      ...client.environments.slice(1).map(({ name }) => `environment ${name}`),
      ...(client.idempotencyHeader === null ? [] : ['the idempotency header']),
      ...client.defaultHeaders.map(({ name }) => `default header ${name}`),
      ...(client.isStainlessHeadersOmitted ? ['omitted Stainless headers'] : []),
      ...(client.timeoutMs === timeoutDefaultMs ? [] : ['the configured timeout']),
      ...(this.isDefaultRetryPolicy(client) ? [] : ['the configured retry policy']),
    ];
    return descriptions.map((description) => this.toWarning(`client: ${description}`, null));
  }

  /** What an option does beyond holding a value: where it is sent, its default, its server variable. */
  private describeOptionBehaviours(option: IClientOptionModel): string[] {
    const subject = `option ${option.name}`;
    return [
      ...(option.transport === null ? [] : [`${subject} sent in the ${option.transport.location}`]),
      ...(option.defaultValue === null ? [] : [`${subject} default`]),
      ...(option.serverVariable === null ? [] : [`${subject} server variable`]),
    ];
  }

  /** Whether the client keeps F12's default retry policy. */
  private isDefaultRetryPolicy(client: IClientModel): boolean {
    const { retryPolicy } = client;
    return (
      retryPolicy.maxRetries === retryDefaults.maxRetries &&
      retryPolicy.initialDelayMs === retryDefaults.initialDelayMs &&
      retryPolicy.maxDelayMs === retryDefaults.maxDelayMs
    );
  }

  /** A resource's default headers and deprecation, and its methods' request defaults and deprecations. */
  private listResourceWarnings(resource: IResourceModel): ITargetWarning[] {
    return [
      ...resource.defaultHeaders.map(({ name }) =>
        this.toWarning(`resource ${resource.name}: default header ${name}`, null),
      ),
      ...(resource.deprecation === null
        ? []
        : [this.toWarning(`resource ${resource.name}: deprecation`, null)]),
      ...listWrittenMethods(resource.methods).flatMap((method) => {
        const subject = `method ${resource.name}.${method.name}`;
        return [
          ...(method.requestDefaults === null ? [] : [`${subject}: request defaults`]),
          ...(method.deprecation === null ? [] : [`${subject}: deprecation`]),
        ].map((description) => this.toWarning(description, method.specPointer));
      }),
    ];
  }

  /**
   * Builds one warning.
   *
   * @param description - the behaviour, naming its subject.
   * @param specPointer - its spec node, or `null`.
   * @returns the warning.
   */
  private toWarning(description: string, specPointer: string | null): ITargetWarning {
    return {
      code: behaviourNotWrittenCode,
      specPointer,
      description: `${description} is not written yet (${goShapeOwner})`,
    };
  }
}
