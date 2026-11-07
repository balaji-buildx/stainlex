import type { KeyPathService } from '@stainlex/config';
import { DiagnosticSeverity, type IDiagnosticLocation } from '@stainlex/diagnostics';

import {
  clientResourceName,
  sharedResourceName,
} from '../constants/reserved-resource-names.constant.js';
import type { ISdkModelBuildContext } from '../interfaces/i-sdk-model-build-context.js';

/** The resource key that holds the headers every request of the resource sends (F10). */
const requestOptionsKey = 'default_request_options';

/**
 * The resource keys each reserved resource cannot apply, reported rather than ignored silently (P1):
 * `$client` is no resource class, and `$shared` holds models only (`Config/KeyNotApplicable`, D49),
 * so it sends no request its `default_request_options` could apply to (M2a task 27).
 */
const unappliedKeysByReservedName: ReadonlyMap<string, readonly string[]> = new Map([
  [
    clientResourceName,
    [
      'subresources',
      'description',
      'custom',
      'deprecated',
      'standalone_api',
      'use_namespace_in_type_names',
    ],
  ],
  [
    sharedResourceName,
    ['subresources', 'description', 'custom', 'skip', 'only', 'deprecated', requestOptionsKey],
  ],
]);

/** A snake_case name: lowercase words of letters and digits joined by single underscores. */
const snakeCasePattern = /^[a-z][a-z0-9]*(?:_[a-z0-9]+)*$/;

/**
 * Reports what the resource tree leaves out or refuses, and the names it keeps but flags (F6), for
 * `ResourceTreeService`.
 *
 * @remarks
 * Kept apart from the tree build, which decides what is generated; this service only words and
 * locates the findings, each at its config key.
 */
export class ResourceTreeReportService {
  /**
   * @param keyPathService - locates each finding at its config key.
   */
  constructor(private readonly keyPathService: KeyPathService) {}

  /**
   * Reports what the reserved resources set but cannot hold: each key a reserved resource cannot
   * apply (`Config/KeyNotApplicable`, Error, D49), `$client`'s `default_request_options`
   * (`Config/NotYetHonoured`, Error, M2a task 27: whether Stainless sends those headers on the
   * client's own methods is UNCONFIRMED, so they are refused rather than guessed) and each method
   * under `$shared` (`Resource/SharedHasMethod`, Error, ruling M39).
   *
   * @param context - the build context.
   */
  reportReservedResources(context: ISdkModelBuildContext): void {
    for (const [reservedName, keyNames] of unappliedKeysByReservedName) {
      const keyTokens = ['resources', reservedName];
      for (const keyName of context.keyOrder.listChildNames(keyTokens)) {
        if (keyNames.includes(keyName)) {
          this.reportNotApplicable([...keyTokens, keyName], reservedName, context);
        }
      }
    }
    const clientTokens = ['resources', clientResourceName];
    if (context.keyOrder.listChildNames(clientTokens).includes(requestOptionsKey)) {
      this.refuse(
        [...clientTokens, requestOptionsKey],
        `whether ${clientResourceName}'s headers are sent on the client's own methods is unconfirmed, so they are not sent`,
        context,
      );
    }
    const methodsTokens = ['resources', sharedResourceName, 'methods'];
    for (const methodName of context.keyOrder.listChildNames(methodsTokens)) {
      context.collector.add({
        code: 'Resource/SharedHasMethod',
        severity: DiagnosticSeverity.error,
        message: `${sharedResourceName} holds models only, so its method ${methodName} is not generated.`,
        location: this.locate([...methodsTokens, methodName], context),
        target: null,
        fix: 'Move the method to a resource, or to $client to put it on the client.',
      });
    }
  }

  /**
   * Reports each name a resource's methods share with the resources beside them, which would make
   * one shadow the other.
   *
   * @param methodOwnerTokens - the key tokens of the resource (or `$client`) the methods belong to.
   * @param resourceNames - the resource names beside them: its sub-resources, or the top level.
   * @param resourceParentTokens - the key tokens the resource names sit under, for the location.
   * @param context - the build context.
   * @returns the shared names, each reported once as `Resource/HasConflict`.
   */
  reportConflicts(
    methodOwnerTokens: readonly string[],
    resourceNames: readonly string[],
    resourceParentTokens: readonly string[],
    context: ISdkModelBuildContext,
  ): string[] {
    const methodNames = context.keyOrder.listChildNames([...methodOwnerTokens, 'methods']);
    const conflictingNames = resourceNames.filter((name) => methodNames.includes(name));
    for (const name of conflictingNames) {
      context.collector.add({
        code: 'Resource/HasConflict',
        severity: DiagnosticSeverity.error,
        message: `The resource ${name} has the name of a method beside it, so neither is generated.`,
        location: this.locate([...resourceParentTokens, name], context),
        target: null,
        fix: 'Rename the resource or the method.',
      });
    }
    return conflictingNames;
  }

  /**
   * Reports each method name of a resource that is not snake_case.
   *
   * @param keyTokens - the resource's key tokens.
   * @param context - the build context.
   */
  reportMethodNames(keyTokens: readonly string[], context: ISdkModelBuildContext): void {
    const methodsTokens = [...keyTokens, 'methods'];
    for (const methodName of context.keyOrder.listChildNames(methodsTokens)) {
      this.reportNotSnakeCase(
        methodName,
        this.locate([...methodsTokens, methodName], context),
        context,
      );
    }
  }

  /**
   * Reports a resource or method name that is not snake_case (Note); it is kept as written.
   *
   * @param name - the name.
   * @param location - where it is written.
   * @param context - the build context.
   */
  reportNotSnakeCase(
    name: string,
    location: IDiagnosticLocation,
    context: ISdkModelBuildContext,
  ): void {
    if (snakeCasePattern.test(name)) {
      return;
    }
    context.collector.add({
      code: 'Name/NotSnakeCase',
      severity: DiagnosticSeverity.note,
      message: `The name ${name} is not snake_case.`,
      location,
      target: null,
      fix: null,
    });
  }

  /**
   * Raises `Config/KeyNotApplicable` (Error, D49) for a key a reserved resource can never apply,
   * which is ignored.
   *
   * @param keyTokens - the key's tokens.
   * @param reservedName - the reserved resource, `$client` or `$shared`.
   * @param context - the build context.
   */
  private reportNotApplicable(
    keyTokens: readonly string[],
    reservedName: string,
    context: ISdkModelBuildContext,
  ): void {
    const location = this.locate(keyTokens, context);
    const keyName = keyTokens.at(-1) ?? 'This key';
    context.collector.add({
      code: 'Config/KeyNotApplicable',
      severity: DiagnosticSeverity.error,
      message: `${location.config?.keyPath ?? keyName} is ignored: ${keyName} does not apply to ${reservedName}.`,
      location,
      target: null,
      fix: `Remove ${keyName}.`,
    });
  }

  /**
   * Raises `Config/NotYetHonoured` (Error) for a key the SDK model reads but cannot build yet.
   *
   * @param keyTokens - the key's tokens.
   * @param reason - why it is not honoured, worded for the message.
   * @param context - the build context.
   */
  refuse(keyTokens: readonly string[], reason: string, context: ISdkModelBuildContext): void {
    const location = this.locate(keyTokens, context);
    context.collector.add({
      code: 'Config/NotYetHonoured',
      severity: DiagnosticSeverity.error,
      message: `${location.config?.keyPath ?? 'This key'} is not honoured yet: ${reason}.`,
      location,
      target: null,
      fix: null,
    });
  }

  /**
   * Locates a resource key, for the findings about it here and in the tree build.
   *
   * @param keyTokens - the key's tokens.
   * @param context - the build context.
   * @returns its location in the config.
   */
  locate(keyTokens: readonly string[], context: ISdkModelBuildContext): IDiagnosticLocation {
    return this.keyPathService.locateConfigKey(context.configDocument, keyTokens);
  }
}
