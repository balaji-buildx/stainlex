import {
  type EditionService,
  type IKeyOwnershipEntry,
  type KeyOwnershipRegistryService,
  type KeyPathService,
  nodeTargetSynonyms,
} from '@stainlex/config';

import { MigrationKeyStatus } from '../enums/migration-key-status.enum.js';
import type { IClassificationRequest } from '../interfaces/i-classification-request.js';
import type { IClassifiedKey } from '../interfaces/i-classified-key.js';
import type { IMigrationClassification } from '../interfaces/i-migration-classification.js';
import type { IMigrationKeyMap } from '../interfaces/i-migration-key-map.js';

const targetsSection = 'targets';
const notYetHonouredCode = 'Config/NotYetHonoured';
const undocumentedKeyCode = 'Config/UndocumentedKey';
const hostedServiceKeyCode = 'Migration/HostedServiceKey';
const deprecatedTargetCode = 'Migration/DeprecatedTarget';

/**
 * Gives every config key and spec extension exactly one status and its owning feature, for the
 * `stainlex migrate` report (F46, P1: nothing is silently ignored).
 *
 * @remarks
 * Nothing here decides what a key is. Ownership comes from `KeyOwnershipRegistryService`, whose
 * table is generated from the feature pages' `stainless_keys`; "honoured" from `honouredKeys`, the
 * list `UnhonouredKeyReportService` judges by; extensions from F8's catalogue and its honoured
 * list. A key takes the first status that fits, in this order: renamed, honoured (local when the
 * key map says so), not yet honoured, undocumented.
 */
export class MigrationClassificationService {
  /**
   * @param keyOwnershipRegistryService - says which feature owns a key.
   * @param keyPathService - reads key paths and matches them against patterns.
   * @param editionService - resolves the editions in force.
   * @param keyMap - the honoured keys, local keys, renames and extensions to judge by.
   */
  constructor(
    private readonly keyOwnershipRegistryService: KeyOwnershipRegistryService,
    private readonly keyPathService: KeyPathService,
    private readonly editionService: EditionService,
    private readonly keyMap: IMigrationKeyMap,
  ) {}

  /**
   * Classifies a config and the extensions its spec uses.
   *
   * @param request - the loaded and validated config, the extension names, and the collector.
   * @returns every key once in source order, every extension once by name, and the editions.
   * @remarks
   * Editions are resolved as in a build: a missing edition is the oldest of its scope and the
   * top-level and target editions never cascade (F3).
   */
  classify(request: IClassificationRequest): IMigrationClassification {
    return {
      keys: request.document.positions.keyPaths().map((keyPath) => this.classifyKey(keyPath)),
      extensions: this.classifyExtensions(request.extensionNames),
      editions: this.editionService.resolve(
        request.config,
        request.collector,
        request.document.positions,
      ),
    };
  }

  /**
   * Classifies one config key.
   *
   * @param keyPath - the key, as the config writes it.
   * @returns its status, owner and diagnostic.
   * @remarks
   * Mirrors the judgement `UnhonouredKeyReportService` makes, so the two cannot disagree about
   * a key. A key with no pattern of its own that sits inside a documented block (a free-form map
   * entry, or a container such as `targets.go.options`) is owned by the nearest owned ancestor;
   * when it is not honoured it is `notYetHonoured` with no diagnostic, because the report raises
   * its finding on the keys beneath it.
   */
  classifyKey(keyPath: string): IClassifiedKey {
    const tokens = this.keyPathService.parse(keyPath);
    const ownEntry = this.keyOwnershipRegistryService.ownerOf(keyPath);
    const rename = this.resolveRename(tokens);
    if (rename !== null) {
      return this.toClassifiedKey(
        keyPath,
        ownEntry?.feature ?? null,
        MigrationKeyStatus.renamed,
        rename,
      );
    }
    if (this.isUndocumented(keyPath, tokens, ownEntry !== null)) {
      return this.toClassifiedKey(keyPath, null, MigrationKeyStatus.undocumented, {
        diagnosticCode: undocumentedKeyCode,
        replacement: null,
      });
    }
    return this.classifyDocumentedKey(keyPath, tokens, ownEntry);
  }

  /**
   * Classifies the extensions a spec uses.
   *
   * @param names - the extension names found in the spec, repeats allowed.
   * @returns one entry per distinct name, sorted by name so the report is deterministic (P3).
   */
  classifyExtensions(names: readonly string[]): readonly IClassifiedKey[] {
    return [...new Set(names)].sort().map((name) => this.classifyExtension(name));
  }

  /** Classifies a documented key that is not renamed: honoured, or not yet honoured. */
  private classifyDocumentedKey(
    keyPath: string,
    tokens: readonly string[],
    ownEntry: IKeyOwnershipEntry | null,
  ): IClassifiedKey {
    const owner = ownEntry?.feature ?? this.resolveEnclosingOwner(tokens);
    if (!this.isHonoured(keyPath, tokens)) {
      return this.toClassifiedKey(keyPath, owner, MigrationKeyStatus.notYetHonoured, {
        diagnosticCode: ownEntry === null ? null : notYetHonouredCode,
        replacement: null,
      });
    }
    const isLocal = this.keyMap.honouredLocalKeys.some((key) => this.isAtOrBeneath(key, tokens));
    return this.toClassifiedKey(
      keyPath,
      owner,
      isLocal ? MigrationKeyStatus.honouredLocal : MigrationKeyStatus.honoured,
      { diagnosticCode: isLocal ? hostedServiceKeyCode : null, replacement: null },
    );
  }

  /** Classifies one extension from F8's catalogue and the honoured list. */
  private classifyExtension(name: string): IClassifiedKey {
    const definition = this.keyMap.extensionCatalogue.find((row) => row.name === name);
    const classified = { key: name, replacement: null };
    if (definition === undefined) {
      return {
        ...classified,
        owner: null,
        status: MigrationKeyStatus.undocumented,
        diagnosticCode: undocumentedKeyCode,
      };
    }
    const isHonoured = this.keyMap.honouredExtensions.some((row) => row.name === name);
    return {
      ...classified,
      owner: definition.owner,
      status: isHonoured ? MigrationKeyStatus.honoured : MigrationKeyStatus.notYetHonoured,
      diagnosticCode: isHonoured ? null : notYetHonouredCode,
    };
  }

  /**
   * Finds the key a renamed key is read as: `targets.node` and everything beneath it is read as
   * `targets.typescript`, and a key beneath a recorded rename is read beneath its replacement.
   */
  private resolveRename(
    tokens: readonly string[],
  ): Pick<IClassifiedKey, 'diagnosticCode' | 'replacement'> | null {
    const [section, targetName] = tokens;
    const synonym = targetName === undefined ? undefined : nodeTargetSynonyms[targetName];
    if (section === targetsSection && synonym !== undefined) {
      return {
        diagnosticCode: deprecatedTargetCode,
        replacement: this.keyPathService.format([section, synonym, ...tokens.slice(2)]),
      };
    }
    const rename = this.keyMap.renames.find(({ keyPath }) => this.isAtOrBeneath(keyPath, tokens));
    if (rename === undefined) {
      return null;
    }
    const renamedLength = this.keyPathService.parse(rename.keyPath).length;
    return {
      diagnosticCode: rename.diagnosticCode,
      replacement: this.keyPathService.format([
        ...this.keyPathService.parse(rename.replacement),
        ...tokens.slice(renamedLength),
      ]),
    };
  }

  /**
   * Tells whether a key is honoured: it matches an honoured pattern, or it is a container above
   * one, as `UnhonouredKeyReportService` judges.
   */
  private isHonoured(keyPath: string, tokens: readonly string[]): boolean {
    const documentedTokens = this.keyOwnershipRegistryService.parseAsDocumented(keyPath);
    return this.keyMap.honouredKeys.some(
      (keyPattern) =>
        this.keyPathService.matches(keyPattern, tokens) ||
        this.keyPathService.matches(keyPattern, documentedTokens) ||
        this.keyPathService.isAncestorOf(keyPattern, documentedTokens),
    );
  }

  /**
   * Tells whether nothing documents a key: a target name with no owner, or a key with no owner and
   * no documented key beneath it.
   */
  private isUndocumented(keyPath: string, tokens: readonly string[], isOwned: boolean): boolean {
    if (isOwned) {
      return false;
    }
    const isTargetName = tokens.length === 2 && tokens[0] === targetsSection;
    return isTargetName || !this.keyOwnershipRegistryService.hasDocumentedDescendants(keyPath);
  }

  /** Finds the owner of the nearest ancestor that has one, for a key with no pattern of its own. */
  private resolveEnclosingOwner(tokens: readonly string[]): string | null {
    for (let length = tokens.length - 1; length > 0; length -= 1) {
      const owner = this.keyOwnershipRegistryService.ownerOf(
        this.keyPathService.format(tokens.slice(0, length)),
      );
      if (owner !== null) {
        return owner.feature;
      }
    }
    return null;
  }

  /** Builds the classified key from its parts. */
  private toClassifiedKey(
    key: string,
    owner: string | null,
    status: MigrationKeyStatus,
    outcome: Pick<IClassifiedKey, 'diagnosticCode' | 'replacement'>,
  ): IClassifiedKey {
    return { key, owner, status, ...outcome };
  }

  /** Tells whether a key is the literal key `keyPath` or lies beneath it. */
  private isAtOrBeneath(keyPath: string, tokens: readonly string[]): boolean {
    const keyTokens = this.keyPathService.parse(keyPath);
    return keyTokens.every((token, position) => tokens[position] === token);
  }
}
