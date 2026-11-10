import type { IGoModuleRequirement } from '../interfaces/i-go-module-requirement.js';

/**
 * The modules a v2 SDK's fixed runtime imports, at the versions the reference SDK requires them:
 * `gjson` and `sjson` directly (`internal/apijson`, `option`), `match` and `pretty` through them
 * (H:go.mod@8dd4897; go-output-observed-v1, "Module and dependencies"). The offline seed pins the
 * same versions (`tools/seeds/go-modules.txt`).
 */
export const goModuleRequirements: readonly IGoModuleRequirement[] = [
  { path: 'github.com/tidwall/gjson', version: 'v1.18.0', isIndirect: false },
  { path: 'github.com/tidwall/sjson', version: 'v1.2.5', isIndirect: false },
  { path: 'github.com/tidwall/match', version: 'v1.1.1', isIndirect: true },
  { path: 'github.com/tidwall/pretty', version: 'v1.2.1', isIndirect: true },
];
