import { isJsonObject, type JsonValue, languageNames } from '@stainlex/config';
import {
  type DiagnosticCollector,
  DiagnosticSeverity,
  type IDiagnosticLocation,
} from '@stainlex/diagnostics';

import { nodeTargetSynonyms } from '../constants/node-target-synonyms.constant.js';
import type { IDeprecationModel } from '../interfaces/i-deprecation-model.js';
import type { ITargetInclusion } from '../interfaces/i-target-inclusion.js';

/** The key of a `deprecated` map that holds the message for every language it does not list. */
const defaultMessageKey = 'default';

/**
 * Reads the per-target attributes the config gives a model, resource or method, and a schema gives a
 * property or union variant: the targets it is excluded from (`skip`, `only`) and its deprecation
 * (`deprecated`) (F6, F7).
 *
 * @remarks
 * Targets are the config reference's language names, in its order, with `node` folded into
 * `typescript`, so `excludedTargets` reads the same whoever built it and a writer compares one
 * spelling. `resolveExcludedTargets` is the one resolver of `skip` and `only`, whoever carries them
 * (D47): `skip` wins over `only` for models, resources, methods, properties and union variants. The extension readers
 * (`ModelExtensionService`, `MethodExtensionService`) read the same keys from untrusted JSON with
 * `readText`, `readTextList` and `readDeprecated` (ruling M53).
 */
export class TargetAttributeService {
  /**
   * Lists every target a language list can name.
   *
   * @returns the targets, in the config reference's order, `node` folded into `typescript`.
   */
  listTargets(): string[] {
    return languageNames.filter((language) => nodeTargetSynonyms[language] === undefined);
  }

  /**
   * Reads a `skip`.
   *
   * @param skip - `true`, a language list, `false` or absent.
   * @returns the languages it excludes: every target for `true`, the list as written for a list,
   *   none otherwise. `node` is not folded here; the caller folds and orders.
   */
  readSkip(skip: boolean | readonly string[] | undefined): readonly string[] {
    if (skip === true) {
      return this.listTargets();
    }
    return skip === undefined || skip === false ? [] : skip;
  }

  /**
   * Reads an `only`.
   *
   * @param only - a language list, or absent.
   * @returns every target the list does not name, or none when it is absent.
   */
  readOnly(only: readonly string[] | undefined): readonly string[] {
    if (only === undefined) {
      return [];
    }
    const kept = only.map((language) => nodeTargetSynonyms[language] ?? language);
    return this.listTargets().filter((target) => !kept.includes(target));
  }

  /**
   * Resolves the targets a placement is excluded from: the one rule for models, resources, methods,
   * properties and union variants (D47).
   *
   * @param inclusion - the placement's `skip` and `only`.
   * @param inheritedTargets - the targets its parent is excluded from.
   * @param reportConflict - raises the `Unsupported/SkipAndOnly` finding where the placement is
   *   located; called when both `skip` and `only` are set.
   * @returns its own excluded targets and the inherited ones, in the config reference's order.
   * @remarks
   * When both `skip` and `only` are set, `skip` wins and `only` is ignored, as F6 specifies, and the
   * Warning says so. The docs state no scope for the rule, so every placement follows it.
   */
  resolveExcludedTargets(
    inclusion: ITargetInclusion,
    inheritedTargets: readonly string[],
    reportConflict: () => void,
  ): string[] {
    const hasSkip = inclusion.skip !== undefined;
    if (hasSkip && inclusion.only !== undefined) {
      reportConflict();
    }
    const excluded = [
      ...inheritedTargets,
      ...this.readSkip(inclusion.skip),
      ...(hasSkip ? [] : this.readOnly(inclusion.only)),
    ].map((language) => nodeTargetSynonyms[language] ?? language);
    return this.listTargets().filter((target) => excluded.includes(target));
  }

  /**
   * Raises `Unsupported/SkipAndOnly` for a config entry.
   *
   * @param location - the entry's location: its key.
   * @param collector - receives the Warning.
   * @param isMerged - whether the entry sets only one of the keys and its schema sets the other, so
   *   the message says they set both together.
   */
  reportSkipAndOnly(
    location: IDiagnosticLocation,
    collector: DiagnosticCollector,
    isMerged = false,
  ): void {
    collector.add({
      code: 'Unsupported/SkipAndOnly',
      severity: DiagnosticSeverity.warning,
      message: `${location.config?.keyPath ?? 'This entry'}${isMerged ? ' and its schema together set' : ' sets'} both skip and only, so only skip applies.`,
      location,
      target: null,
      fix: 'Remove only, or remove skip.',
    });
  }

  /**
   * Merges the inclusions two or more carriers give one placement, such as a model's config and its
   * schema's extensions.
   *
   * @param inclusions - the carriers' inclusions.
   * @returns the one inclusion that excludes every target any carrier excludes: skips add up (`true`
   *   wins), and the languages every `only` names are kept. A key no carrier sets stays unset.
   */
  mergeInclusions(...inclusions: readonly ITargetInclusion[]): ITargetInclusion {
    const skips = inclusions.flatMap(({ skip }) => (skip === undefined ? [] : [skip]));
    const onlys = inclusions.flatMap(({ only }) => (only === undefined ? [] : [only]));
    const keptByOnly = onlys.map((only) =>
      only.map((language) => nodeTargetSynonyms[language] ?? language),
    );
    return {
      ...(skips.length === 0
        ? {}
        : { skip: skips.includes(true) ? true : skips.flatMap((skip) => this.readSkip(skip)) }),
      ...(onlys.length === 0
        ? {}
        : {
            only: this.listTargets().filter((target) =>
              keptByOnly.every((kept) => kept.includes(target)),
            ),
          }),
    };
  }

  /**
   * Resolves a resource's or method's deprecation.
   *
   * @param deprecated - its `deprecated`: a message, a map of messages by language, or absent.
   * @returns the deprecation, or `null` when it is not deprecated.
   * @remarks
   * In the map form, `default` is the message of every target the map does not list. A map without
   * `default` deprecates only the targets it lists (UNCONFIRMED, D38: the config reference documents
   * `default` but not its absence). A `typescript` entry wins over a `node` one.
   */
  resolveDeprecation(
    deprecated: string | Readonly<Record<string, string>> | undefined,
  ): IDeprecationModel | null {
    if (deprecated === undefined) {
      return null;
    }
    if (typeof deprecated === 'string') {
      return { defaultMessage: deprecated, byTarget: [] };
    }
    const synonymByTarget = Object.fromEntries(
      Object.entries(nodeTargetSynonyms).map(([synonym, target]) => [target, synonym]),
    );
    return {
      defaultMessage: deprecated[defaultMessageKey] ?? null,
      byTarget: this.listTargets().flatMap((target) => {
        const synonym = synonymByTarget[target];
        const message =
          deprecated[target] ?? (synonym === undefined ? undefined : deprecated[synonym]);
        return message === undefined ? [] : [{ target, message }];
      }),
    };
  }

  /**
   * Reads a text value of untrusted JSON, such as an extension's `to`.
   *
   * @param value - the value, if there is one.
   * @returns it when it is a string, else `undefined`.
   */
  readText(value: JsonValue | undefined): string | undefined {
    return typeof value === 'string' ? value : undefined;
  }

  /**
   * Reads a list of text values of untrusted JSON, such as an extension's `only`.
   *
   * @param value - the value, if there is one.
   * @returns its strings, in order, when it is a list, else `undefined`.
   */
  readTextList(value: JsonValue | undefined): string[] | undefined {
    return value !== undefined && Array.isArray(value)
      ? value.flatMap((item: JsonValue) => (typeof item === 'string' ? [item] : []))
      : undefined;
  }

  /**
   * Reads a `deprecated` value of untrusted JSON: a message, or a map of messages by language.
   *
   * @param value - the value, if there is one.
   * @returns the message or the map of its string entries, else `undefined`.
   */
  readDeprecated(
    value: JsonValue | undefined,
  ): string | Readonly<Record<string, string>> | undefined {
    if (value === undefined || typeof value === 'string') {
      return value;
    }
    return isJsonObject(value)
      ? Object.fromEntries(
          Object.entries(value).flatMap(([language, message]) =>
            typeof message === 'string' ? [[language, message]] : [],
          ),
        )
      : undefined;
  }
}
