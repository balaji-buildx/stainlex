import { GoSurface } from '../enums/go-surface.enum.js';
import { runtimeModulePath } from './go-target.constant.js';

/**
 * The lines of the common runtime templates that differ by surface, by slot name. The common files
 * are identical in H (hypeman-go v0.21.0, `8dd4897`) and O (OneBusAway go-sdk v1.16.0, `f279718`)
 * but for these lines (go-output-observed-v1-3, "Update, 2026-11-13: the other common files"), so
 * each surface fills them with its own:
 * - `surface-imports`: v1 also imports `internal/param` (O:internal/requestconfig/requestconfig.go:25@f279718);
 * - `query-encoding`: v2's `URLQuery` returns an error (H:internal/requestconfig/requestconfig.go:118-122@8dd4897),
 *   v1's does not (O :119);
 * - `surface-functions`: v1's `UseDefaultParam` (O :196-202). v2 has none: its empty text leaves the
 *   one blank line between the functions around it.
 *
 * O spells the empty interface `interface{}` in some signatures (O :91, :229, :571) and `any` in
 * others (O:field.go:23@f279718); the two are one type, so the common files keep `any` on both.
 *
 * The texts name the runtime's placeholder module path, which is renamed with the rest of the file.
 */
export const goSurfaceTemplateSlots: Readonly<Record<GoSurface, ReadonlyMap<string, string>>> = {
  [GoSurface.v1]: new Map([
    [
      'surface-imports',
      [
        `\t"${runtimeModulePath}/internal/apiquery"`,
        `\t"${runtimeModulePath}/internal/param"`,
      ].join('\n'),
    ],
    ['query-encoding', '\t\tu, isEncoded = appendQuery(u, queryer.URLQuery().Encode()), true'],
    [
      'surface-functions',
      [
        '',
        '// UseDefaultParam sets dst to the default src when dst is not present and',
        '// src is not nil.',
        'func UseDefaultParam[T any](dst *param.Field[T], src *T) {',
        '\tif !dst.Present && src != nil {',
        '\t\tdst.Value = *src',
        '\t\tdst.Present = true',
        '\t}',
        '}',
        '',
      ].join('\n'),
    ],
  ]),
  [GoSurface.v2]: new Map([
    ['surface-imports', `\t"${runtimeModulePath}/internal/apiquery"`],
    [
      'query-encoding',
      [
        '\t\tquery, err := queryer.URLQuery()',
        '\t\tif err != nil {',
        '\t\t\treturn nil, "", "", err',
        '\t\t}',
        '\t\tu, isEncoded = appendQuery(u, query.Encode()), true',
      ].join('\n'),
    ],
    ['surface-functions', ''],
  ]),
};
