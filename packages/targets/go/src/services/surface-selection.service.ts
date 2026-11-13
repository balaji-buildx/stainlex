import type { IGoTargetModel, ISdkModel } from '@stainlex/sdk-model';
import {
  type IUnwritableShape,
  TargetConfigurationException,
  UnwritableShapeKind,
} from '@stainlex/writer-kit';

import { enableV2ContradictedByCodeStyle } from '../constants/go-surface-options.constant.js';
import { goTarget } from '../constants/go-target.constant.js';
import { goShapeOwner } from '../constants/go-written-scope.constant.js';
import { GoSurface } from '../enums/go-surface.enum.js';
import type { IGoNamingContext } from '../interfaces/i-go-naming-context.js';
import type { IGoUnwrittenSelection } from '../interfaces/i-go-unwritten-selection.js';

/**
 * Selects the Go surface an SDK is written as, the one rule the writer, the shape finder, the
 * conformance driver and the language profile share (F23, "Two surface generations").
 *
 * @remarks
 * `options.enable_v2: true` selects v2 and everything else, including no option, selects v1: the
 * config reference gives `enable_v2` a default of `false` and says it turns on the V2 generator
 * (config-reference-targets.md, retrieved 2026-11-10), and the observed SDKs agree (hypeman sets it
 * and is v2; knock and OneBusAway set neither and are v1). `options.code_style` has no stated
 * effect (UNCONFIRMED), so it selects nothing; it only conflicts with an `enable_v2` that names the
 * other surface (`Go/ConflictingSurfaceOptions`).
 */
export class SurfaceSelectionService {
  /**
   * Selects the surface.
   *
   * @param goTargetModel - the Go target, or `null` when `targets.go` is absent.
   * @returns v2 when `enable_v2` is `true`, otherwise v1.
   * @throws TargetConfigurationException (`Go/ConflictingSurfaceOptions`) when `code_style` and
   *   `enable_v2` name different surfaces.
   */
  selectSurface(goTargetModel: IGoTargetModel | null): GoSurface {
    const enableV2 = goTargetModel?.enableV2;
    const codeStyle = goTargetModel?.codeStyle;
    const contradictedEnableV2 =
      codeStyle === undefined || codeStyle === null
        ? undefined
        : enableV2ContradictedByCodeStyle.get(codeStyle);
    if (contradictedEnableV2 !== undefined && enableV2 === contradictedEnableV2) {
      throw new TargetConfigurationException(
        goTarget,
        'Go/ConflictingSurfaceOptions',
        'targets.go.options.code_style',
        `targets.go.options.code_style ('${codeStyle}') and targets.go.options.enable_v2 (${String(enableV2)}) name different Go surfaces. Remove one of them, or make them agree.`,
      );
    }
    return enableV2 === true ? GoSurface.v2 : GoSurface.v1;
  }

  /**
   * Resolves what every name of the SDK is written with.
   *
   * @param model - the SDK model.
   * @returns the model's casing and the selected surface.
   * @throws TargetConfigurationException (`Go/ConflictingSurfaceOptions`) as `selectSurface` does.
   */
  resolveNamingContext(model: ISdkModel): IGoNamingContext {
    return { casing: model.casing, surface: this.selectSurface(model.goTarget) };
  }

  /**
   * Lists what the surface options ask for that the writer does not write yet, so core reports each
   * as `Unsupported/NotYetWritten` and does not build the target (P1).
   *
   * @param goTargetModel - the Go target.
   * @param surface - the surface `selectSurface` selected for it.
   * @returns a shape for each of: the v1 surface (the writer writes only v2 until its v1 tasks
   *   land), a string `enable_v2` (the reference's prose mentions `migration`, its type says
   *   boolean: UNCONFIRMED) and `code_style: v2_migration`, which names no surface.
   */
  listUnwrittenSelectionShapes(
    goTargetModel: IGoTargetModel,
    surface: GoSurface,
  ): IUnwritableShape[] {
    const unwritten: IGoUnwrittenSelection[] = [];
    if (typeof goTargetModel.enableV2 === 'string') {
      unwritten.push({
        description: `enable_v2 as the string '${goTargetModel.enableV2}'`,
        option: 'enable_v2',
      });
    } else if (surface === GoSurface.v1) {
      unwritten.push({
        description: 'the Go v1 surface (set enable_v2: true for v2)',
        option: 'enable_v2',
      });
    }
    if (goTargetModel.codeStyle === 'v2_migration') {
      unwritten.push({ description: 'code_style v2_migration', option: 'code_style' });
    }
    return unwritten.map(({ description, option }) => ({
      kind: UnwritableShapeKind.outsideSkeleton,
      specPointer: null,
      configKeyPath: `targets.go.options.${option}`,
      owner: goShapeOwner,
      description,
    }));
  }
}
