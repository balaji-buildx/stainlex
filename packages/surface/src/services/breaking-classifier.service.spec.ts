import { describe, expect, it } from 'vitest';

import { CompatibilityVerdict } from '../enums/compatibility-verdict.enum.js';
import { SurfaceChangeKind } from '../enums/surface-change-kind.enum.js';
import { SurfaceSymbolKind } from '../enums/surface-symbol-kind.enum.js';
import { SurfaceClassificationException } from '../exceptions/surface-classification.exception.js';
import type { IPublicSurface } from '../interfaces/i-public-surface.js';
import type { ISurfaceSymbol } from '../interfaces/i-surface-symbol.js';
import { BreakingClassifierService } from './breaking-classifier.service.js';
import { SurfaceDiffService } from './surface-diff.service.js';
import { TypeScriptCompatibilityRules } from './typescript.compatibility-rules.js';

const classifier = new BreakingClassifierService(new SurfaceDiffService(), [
  new TypeScriptCompatibilityRules(),
]);

/**
 * Builds a property symbol.
 *
 * @param path - its path.
 * @param typeText - its type text.
 * @returns the symbol.
 */
function property(path: string, typeText = 'string'): ISurfaceSymbol {
  return {
    path,
    kind: SurfaceSymbolKind.property,
    typeText,
    isOptional: false,
    isNullable: false,
    parameters: [],
    returnTypeText: null,
    isTypeOnly: false,
    isProtected: false,
    owner: null,
  };
}

/**
 * Builds an optional property symbol.
 *
 * @param path - its path.
 * @returns the symbol.
 */
function optionalProperty(path: string): ISurfaceSymbol {
  return { ...property(path), isOptional: true };
}

/**
 * Builds a surface.
 *
 * @param target - its target.
 * @param symbols - its symbols.
 * @returns the surface.
 */
function surfaceOf(target: string, ...symbols: ISurfaceSymbol[]): IPublicSurface {
  return { target, symbols };
}

describe('BreakingClassifierService', () => {
  it('gives each change its verdict, and marks the classification breaking', () => {
    const base = surfaceOf('typescript', property('Message#id'), property('Message#role'));
    const head = surfaceOf(
      'typescript',
      property('Message#id'),
      property('Message#type', 'number'),
    );

    const classification = classifier.classify(base, head);

    expect(classification.changes.map(({ change, verdict }) => [change.path, verdict])).toEqual([
      ['Message#role', CompatibilityVerdict.breaking],
      ['Message#type', CompatibilityVerdict.breaking],
    ]);
    expect(classification.isBreaking).toBe(true);
  });

  it('judges a removal inside an owner move breaking, and the move itself neutral', () => {
    const declaration = 'resources/messages:Message';
    const member = (owner: string, name: string): ISurfaceSymbol => ({
      ...property(`${owner}#${name}`),
      owner: { declaration, path: owner },
    });
    const base = surfaceOf(
      'typescript',
      member('Anthropic.Messages.Message', 'id'),
      member('Anthropic.Messages.Message', 'role'),
    );
    const head = surfaceOf('typescript', member('Anthropic.Message', 'role'));

    const classification = classifier.classify(base, head);

    expect(
      classification.changes.map(({ change, verdict }) => [change.kind, change.path, verdict]),
    ).toEqual([
      [SurfaceChangeKind.ownerMoved, 'Anthropic.Message', CompatibilityVerdict.neutral],
      [SurfaceChangeKind.removed, 'Anthropic.Messages.Message#id', CompatibilityVerdict.breaking],
    ]);
    expect(classification.isBreaking).toBe(true);
  });

  it('is not breaking when every change is additive or neutral', () => {
    const base = surfaceOf('typescript', property('Message#id'));
    const head = surfaceOf('typescript', property('Message#id'), optionalProperty('Message#type'));

    expect(classifier.classify(base, head).isBreaking).toBe(false);
    expect(classifier.classify(base, base)).toEqual({ changes: [], isBreaking: false });
  });

  it('refuses two surfaces of different targets', () => {
    expect(() => classifier.classify(surfaceOf('typescript'), surfaceOf('python'))).toThrow(
      SurfaceClassificationException,
    );
  });

  it('refuses a target no rules are registered for', () => {
    expect(() => classifier.classify(surfaceOf('go'), surfaceOf('go'))).toThrow(
      'No compatibility rules are registered for the go target.',
    );
  });
});
