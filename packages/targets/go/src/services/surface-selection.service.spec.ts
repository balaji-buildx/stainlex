import type { IGoTargetModel } from '@stainlex/sdk-model';
import { TargetConfigurationException } from '@stainlex/writer-kit';
import { describe, expect, it } from 'vitest';

import { GoSurface } from '../enums/go-surface.enum.js';
import { SurfaceSelectionService } from './surface-selection.service.js';

const surfaceSelectionService = new SurfaceSelectionService();

/** A `targets.go` model with the given keys. */
const goTargetOf = (keys: Partial<IGoTargetModel>): IGoTargetModel => ({
  target: 'go',
  packageName: 'acme',
  ...keys,
});

describe('SurfaceSelectionService (M5b task 444)', () => {
  it('selects v1 when no option is set, or when targets.go is absent', () => {
    expect(surfaceSelectionService.selectSurface(goTargetOf({}))).toBe(GoSurface.v1);
    expect(surfaceSelectionService.selectSurface(null)).toBe(GoSurface.v1);
  });

  it('selects v2 for enable_v2: true and v1 for enable_v2: false', () => {
    expect(surfaceSelectionService.selectSurface(goTargetOf({ enableV2: true }))).toBe(
      GoSurface.v2,
    );
    expect(surfaceSelectionService.selectSurface(goTargetOf({ enableV2: false }))).toBe(
      GoSurface.v1,
    );
  });

  it('lets code_style select nothing by itself: it has no stated effect', () => {
    expect(surfaceSelectionService.selectSurface(goTargetOf({ codeStyle: 'v2' }))).toBe(
      GoSurface.v1,
    );
    expect(surfaceSelectionService.selectSurface(goTargetOf({ codeStyle: 'v2_migration' }))).toBe(
      GoSurface.v1,
    );
    expect(surfaceSelectionService.selectSurface(goTargetOf({ codeStyle: null }))).toBe(
      GoSurface.v1,
    );
  });

  it('accepts a code_style that agrees with enable_v2', () => {
    expect(
      surfaceSelectionService.selectSurface(goTargetOf({ enableV2: true, codeStyle: 'v2' })),
    ).toBe(GoSurface.v2);
    expect(
      surfaceSelectionService.selectSurface(goTargetOf({ enableV2: false, codeStyle: 'v1' })),
    ).toBe(GoSurface.v1);
    expect(
      surfaceSelectionService.selectSurface(
        goTargetOf({ enableV2: true, codeStyle: 'v2_migration' }),
      ),
    ).toBe(GoSurface.v2);
  });

  it.each([
    { enableV2: true, codeStyle: 'v1' as const },
    { enableV2: false, codeStyle: 'v2' as const },
  ])(
    'raises Go/ConflictingSurfaceOptions for enable_v2: $enableV2 with code_style: $codeStyle',
    (keys) => {
      expect(() => surfaceSelectionService.selectSurface(goTargetOf(keys))).toThrow(
        /targets\.go\.options\.code_style.*targets\.go\.options\.enable_v2/,
      );
      try {
        surfaceSelectionService.selectSurface(goTargetOf(keys));
        expect.unreachable('the conflict was not raised');
      } catch (error) {
        expect(error).toBeInstanceOf(TargetConfigurationException);
        expect(error).toMatchObject({
          target: 'go',
          diagnosticCode: 'Go/ConflictingSurfaceOptions',
          configKeyPath: 'targets.go.options.code_style',
        });
      }
    },
  );
});
