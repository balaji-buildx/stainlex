import { describe, expect, it } from 'vitest';

import { diagnosticCatalogue } from '../constants/diagnostic-catalogue.constant.js';
import { DiagnosticSeverity } from '../enums/diagnostic-severity.enum.js';
import { SuppressionKind } from '../enums/suppression-kind.enum.js';
import type { IDiagnostic } from '../interfaces/i-diagnostic.js';
import type { ISuppressionRule } from '../interfaces/i-suppression-rule.js';
import type { ISuppressionScope } from '../interfaces/i-suppression-scope.js';
import { DiagnosticSuppressionService } from './diagnostic-suppression.service.js';

const service = new DiagnosticSuppressionService(diagnosticCatalogue);
const completeRun: ISuppressionScope = { reportsUnused: true, unreachedCodes: [] };

const ruleLocation = { file: 'stainless.yml', line: 30, column: 5, keyPath: 'diagnostics.ignored' };

/** A diagnostic of `code`, optionally at a spec pointer, a config key path or a target. */
function diagnostic(
  code: string,
  severity: DiagnosticSeverity,
  where: { jsonPointer?: string; keyPath?: string; target?: string; symbol?: string } = {},
): IDiagnostic {
  return {
    code,
    severity,
    message: `${code} message`,
    location: {
      spec:
        where.jsonPointer === undefined
          ? null
          : { file: 'openapi.yml', line: 3, column: 1, jsonPointer: where.jsonPointer },
      config:
        where.keyPath === undefined
          ? null
          : { file: 'stainless.yml', line: 2, column: 1, keyPath: where.keyPath },
      surface:
        where.target === undefined || where.symbol === undefined
          ? null
          : { target: where.target, symbol: where.symbol },
    },
    target: where.target ?? null,
    fix: null,
  };
}

function rule(code: string, kind: SuppressionKind, value: string | null): ISuppressionRule {
  return { code, kind, value, target: null, reason: null, ruleLocation };
}

describe('DiagnosticSuppressionService', () => {
  it('f4-acceptance-1: Model/Recommended: true suppresses exactly those notes and no others', () => {
    const recommended = diagnostic('Model/Recommended', DiagnosticSeverity.note);
    const other = diagnostic('Endpoint/NotConfigured', DiagnosticSeverity.note);

    const { diagnostics: kept } = service.apply(
      [recommended, other],
      [rule('Model/Recommended', SuppressionKind.everywhere, null)],
      completeRun,
    );

    expect(kept).toEqual([other]);
  });

  it('f4-acceptance-2: a location entry that matches nothing yields one Config/UnusedIgnore naming the entry', () => {
    const { diagnostics: kept } = service.apply(
      [
        diagnostic('Endpoint/NotConfigured', DiagnosticSeverity.note, {
          jsonPointer: '/paths/~1a/get',
        }),
      ],
      [rule('Endpoint/NotConfigured', SuppressionKind.location, '/paths/~1gone/get')],
      completeRun,
    );

    const unused = kept.filter((entry) => entry.code === 'Config/UnusedIgnore');
    expect(unused).toHaveLength(1);
    expect(unused[0]?.severity).toBe(DiagnosticSeverity.note);
    expect(unused[0]?.message).toBe(
      'The diagnostics.ignored entry for Endpoint/NotConfigured at /paths/~1gone/get matches no diagnostic.',
    );
    expect(unused[0]?.location.config).toEqual(ruleLocation);
    expect(kept).toHaveLength(2);
  });

  it('matches a spec pointer that equals or descends from the rule, and not a sibling prefix', () => {
    const at = (jsonPointer: string): IDiagnostic =>
      diagnostic('Endpoint/NotConfigured', DiagnosticSeverity.note, { jsonPointer });

    const { diagnostics: kept } = service.apply(
      [at('/paths/~1health'), at('/paths/~1health/get'), at('/paths/~1healthz/get')],
      [rule('Endpoint/NotConfigured', SuppressionKind.location, '/paths/~1health')],
      completeRun,
    );

    expect(kept.map((entry) => entry.location.spec?.jsonPointer)).toEqual(['/paths/~1healthz/get']);
  });

  it('matches a config key path on the config location, equal or below', () => {
    const at = (keyPath: string): IDiagnostic =>
      diagnostic('Config/NotYetHonoured', DiagnosticSeverity.note, { keyPath });

    const { diagnostics: kept } = service.apply(
      [at('pagination'), at('pagination[0].name'), at('pagination_x')],
      [rule('Config/NotYetHonoured', SuppressionKind.location, 'pagination')],
      completeRun,
    );

    expect(kept.map((entry) => entry.location.config?.keyPath)).toEqual(['pagination_x']);
  });

  it('matches a target rule on the diagnostic target only', () => {
    const typescript = diagnostic('Model/NotFound', DiagnosticSeverity.error, {
      target: 'typescript',
    });
    const python = diagnostic('Model/NotFound', DiagnosticSeverity.error, { target: 'python' });

    const { diagnostics: kept } = service.apply(
      [typescript, python],
      [rule('Model/NotFound', SuppressionKind.target, 'typescript')],
      completeRun,
    );

    expect(kept).toEqual([python]);
  });

  it('an entry with location and target suppresses only the diagnostic matching both', () => {
    const at = (jsonPointer: string, target: string): IDiagnostic =>
      diagnostic('Model/NotFound', DiagnosticSeverity.error, { jsonPointer, target });
    const both = at('/components/schemas/Widget', 'typescript');
    const wrongTarget = at('/components/schemas/Widget', 'python');
    const wrongLocation = at('/components/schemas/Other', 'typescript');

    const { diagnostics: kept } = service.apply(
      [both, wrongTarget, wrongLocation],
      [
        {
          ...rule('Model/NotFound', SuppressionKind.location, '/components/schemas/Widget'),
          target: 'typescript',
        },
      ],
      completeRun,
    );

    expect(kept).toEqual([wrongTarget, wrongLocation]);
  });

  it('f4-acceptance-5: never suppresses a Fatal, even when a rule names its code', () => {
    const fatal = diagnostic('OpenAPISpecFatalError', DiagnosticSeverity.fatal);

    const { diagnostics: kept } = service.apply(
      [fatal],
      [rule('OpenAPISpecFatalError', SuppressionKind.everywhere, null)],
      { reportsUnused: false, unreachedCodes: [] },
    );

    expect(kept).toEqual([fatal]);
  });

  it('reports no stale entry when the run did not complete', () => {
    const { diagnostics: kept } = service.apply(
      [],
      [rule('Model/Recommended', SuppressionKind.everywhere, null)],
      {
        reportsUnused: false,
        unreachedCodes: [],
      },
    );

    expect(kept).toEqual([]);
  });

  it('lint never reports an ignore of TestCommandError as unused', () => {
    const { diagnostics: kept } = service.apply(
      [],
      [
        rule('TestCommandError', SuppressionKind.everywhere, null),
        rule('Model/Recommended', SuppressionKind.everywhere, null),
      ],
      { reportsUnused: true, unreachedCodes: ['TestCommandError'] },
    );

    expect(kept.map((entry) => entry.message)).toEqual([
      'The diagnostics.ignored entry for Model/Recommended matches no diagnostic.',
    ]);
  });

  it('returns the kept diagnostics and the stale notes in output order', () => {
    const warning = diagnostic('Model/NotFound', DiagnosticSeverity.error);

    const { diagnostics: kept } = service.apply(
      [warning],
      [rule('Model/Recommended', SuppressionKind.everywhere, null)],
      completeRun,
    );

    expect(kept.map((entry) => entry.code)).toEqual(['Model/NotFound', 'Config/UnusedIgnore']);
  });

  describe('a surface acknowledgement (F41, stainlex-own)', () => {
    const surfaceRule = rule(
      'Breaking/SurfaceChanged',
      SuppressionKind.location,
      'typescript:Client.messages.create',
    );
    const create = diagnostic('Breaking/SurfaceChanged', DiagnosticSeverity.error, {
      target: 'typescript',
      symbol: 'Client.messages.create',
    });

    it('suppresses that symbol of that target and no other', () => {
      const otherSymbol = diagnostic('Breaking/SurfaceChanged', DiagnosticSeverity.error, {
        target: 'typescript',
        symbol: 'Client.messages.list',
      });
      const otherTarget = diagnostic('Breaking/SurfaceChanged', DiagnosticSeverity.error, {
        target: 'python',
        symbol: 'Client.messages.create',
      });

      const { diagnostics: kept } = service.apply(
        [create, otherSymbol, otherTarget],
        [surfaceRule],
        completeRun,
      );

      expect(kept).toEqual([otherSymbol, otherTarget]);
    });

    it('does not suppress another code at that symbol', () => {
      const unreadable = diagnostic('Breaking/SurfaceUnreadable', DiagnosticSeverity.error, {
        target: 'typescript',
        symbol: 'Client.messages.create',
      });

      const { diagnostics: kept } = service.apply([unreadable], [surfaceRule], completeRun);

      expect(kept.map((entry) => entry.code)).toEqual([
        'Breaking/SurfaceUnreadable',
        'Config/UnusedIgnore',
      ]);
    });

    it('is not read as a config key path when the diagnostic has no surface', () => {
      const atConfig = diagnostic('Breaking/SurfaceChanged', DiagnosticSeverity.error, {
        keyPath: 'typescript:Client.messages.create',
      });

      expect(service.apply([atConfig], [surfaceRule], completeRun).diagnostics).toContainEqual(
        atConfig,
      );
    });

    it('an acknowledgement keyed on an alias path matches no change, so it is reported unused', () => {
      const aliasRule = rule(
        'Breaking/SurfaceChanged',
        SuppressionKind.location,
        'typescript:Message.create',
      );

      const { diagnostics: kept } = service.apply([create], [aliasRule], completeRun);

      expect(kept.map((entry) => entry.code)).toEqual([
        'Breaking/SurfaceChanged',
        'Config/UnusedIgnore',
      ]);
      expect(kept.at(-1)?.message).toBe(
        'The diagnostics.ignored entry for Breaking/SurfaceChanged at typescript:Message.create matches no diagnostic.',
      );
    });

    it('a rule left unmatched once the baseline moves gives Config/UnusedIgnore', () => {
      expect(
        service.apply([], [surfaceRule], completeRun).diagnostics.map((entry) => entry.code),
      ).toEqual(['Config/UnusedIgnore']);
    });

    it('returns each removed diagnostic with the first rule that matched it, and never a Fatal', () => {
      const reasoned: ISuppressionRule = { ...surfaceRule, reason: 'dropped on purpose' };
      const secondRule: ISuppressionRule = { ...surfaceRule, reason: 'a later reason' };
      const fatal = diagnostic('Repo/CustomCodeChanged', DiagnosticSeverity.fatal);
      const fatalRule = rule('Repo/CustomCodeChanged', SuppressionKind.everywhere, null);

      const outcome = service.apply(
        [create, fatal],
        [reasoned, secondRule, fatalRule],
        completeRun,
      );

      expect(outcome.suppressed).toEqual([{ diagnostic: create, rule: reasoned }]);
      expect(outcome.diagnostics).toContainEqual(fatal);
    });
  });
});
