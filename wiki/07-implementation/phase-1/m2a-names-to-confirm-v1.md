---
title: M2a names to confirm (v1) — the 30 name rows of the M2a plans
version: 1
status: confirmed 2026-11-06 (see Confirmed (2026-11-06) below)
milestone: M2a
---

# M2a names to confirm (v1)

**stainlex** is the open-source SDK generator with the full functionality of
Stainless and native `stainless.yml` migration. Its names are suggest-and-confirm
([naming conventions](../conventions/naming-conventions-v1.md)). This page gathers the 30 names the four M2a
plans propose, deduplicated, so nothing depends on the SDD ledgers under `.superpowers/sdd/`.

The rows come from the [foundation](m2a-foundation-plan-v1.md), [harness](m2a-harness-plan-v1.md),
[client](m2a-client-plan-v1.md) and [protocol](m2a-protocol-plan-v1.md) plans (their "Names to confirm"
tables, and the foundation's inline lines for tasks 2–6). Names that only restate
[appendix §B](m2-design-appendix-v1.md) are left out. The task numbers are the plans' own.

## Names

| # | Proposed | Plan / task | Alternatives |
|---|---|---|---|
| 1 | `ClientAuthHeaderService` — the one `authMembers` unit (R1) | foundation 2; client 22; protocol 43, 45 | `AuthHeaderWriterService`; `ClientAuthMemberService` |
| 2 | `PathParameterShapeService` | foundation 2 | `PathTypeShapeService` |
| 3 | `sdk-model-schema.module.ts` / `createSchemaModelServices` | foundation 3 | `sdk-model-types.module.ts` / `createTypeModelServices` |
| 4 | `ExtensionScopeService`, `NamingOverrideExtensionService`, `SecurityRoleCheckService` | foundation 4 | — |
| 5 | `IProcessLauncher`, `ILaunchRequest`, `ILaunchedProcess` | foundation 6 | `IProcessSupervisor`, `ISpawnRequest`, `IRunningProcess` |
| 6 | Harness enums `ContractRow`, `CallMode`, `ScriptedAction`, `RequestOrder`, `GapKind` | harness 10 | — |
| 7 | Format interfaces `IScenarioClient`, `IScriptedRoute`, `IScenarioExpectation`, `IValueMatcher`, `IExpectedBody`, `IExpectedGap`, `IExpectedError`, `IExpectedResponse`, `ILoadedScenario`; `ScenarioInvalidException` | harness 10 | — |
| 8 | Server `IMonotonicClock`, `PerformanceClock` (`performance.clock.ts`), `IScriptedServerHandle`, `IRecordedRequest` | harness 11 | — |
| 9 | Report `IDriverReport`, `IDriverCallOutcome`, `IDriverError`, `IDriverResponse`; `OutcomeComparisonService` (if split) | harness 13 | — |
| 10 | Writer-kit `IToolCommand`, `IConformanceDriver.compileCommand`, `IConformanceNamePair`, `IConformanceMethodName` | harness 14 | — |
| 11 | Driver template tree `packages/targets/typescript/conformance/src/` (`driver.ts`, `fetch-guard.ts`, `call-runner.ts`) | harness 14 | — |
| 12 | `TypeScriptConformanceDriver`, `conformance-option-names.constant.ts` | harness 16 | — |
| 13 | Run `IDriverRunRequest`, `IDriverRunOutcome`, `IDriverInput`, `IScenarioRunContext`, `IScenarioResult` | harness 17 | — |
| 14 | Core `ConformanceRunnerService`, `ChildProcessDriverRunner`, `IConformanceRequest`, `IConformanceReport`, `IBuildWithModel`, `buildWithModel`, `resolveIsolatedEnvironment`, `ConformanceFixtureBuildException`, `ConformanceDriverMissingException` | harness 18 | — |
| 15 | Smoke scenario `harness/harness-smoke-1`; e2e `test/e2e/m2a-conformance.e2e.spec.ts` | harness 19 | appendix §B's single `m2-typescript-target.e2e.spec.ts` |
| 16 | Fixtures `basic`, `client-core`, `client-quiet`, `auth-legacy`, `auth`, `serialisation`, `serialisation-repeat-dots`, `pagination`, `pagination-single` | harness 19; client 27, 32; protocol 46, 52, 55 | `client`, `client-omit-headers` |
| 17 | Slot engine `ClientBaseSlot`, `ClientBaseSlotFault`, `IClientBaseSlotFill`, `IClientBaseSlotWriter`, `ClientBaseSlotException` | client 21 | `ClientTemplateSlot…` |
| 18 | New slots `clientImports`, `environments`, `optionAssignments`, `defaultQuery`, `initialRetryDelay`, `maxRetryDelay`, `authQuery`, `queryArrayFormat`, `queryNestedFormat` | client 22, 26; protocol 42, 48 | one `retryBackoff` block; one `queryFormat` block |
| 19 | Runtime constant `requestIDHeader` in `internal/headers.ts` | client 22, 31 | a literal at each read, as AN |
| 20 | Model `ClientOptionValue`, `IHeaderEntryModel`, `IOptionTransportModel`, `OptionTransportLocation`, `IRequestDefaultsModel`, `IResourceModel.defaultHeaders`, `IClientModel.isStainlessHeadersOmitted` | client 24–32 | `IDefaultHeaderModel` |
| 21 | Services `ClientOptionModelService`, `EnvironmentModelService`, `DurationService` | client 24, 25, 28 | — |
| 22 | Harness additions `IExpectedError.message`, `.errorClass` (+ neutral keys `bad_request` … `api`), `captureLogs`, `logs`, verb-helper targets, `IScenarioCall.waitMs` | client 27, 31, 33, 34; protocol 46 | `delayBeforeMs` for `waitMs` |
| 23 | Parity case `wire.models.retrieve.request-id`; milestone member `Milestone.m2a = 'M2a'` | client 23; protocol X6 | — |
| 24 | sdk-model `SecuritySchemeSourceService`, `SecurityRequirementService` | protocol 40, 41 | `SecuritySchemeOverrideService`; fold into `ClientModelService` |
| 25 | `ISecurityRequirementModel { schemeName, scopes }` | protocol 40 | `ISecurityRequirement` |
| 26 | Model fields `ISecuritySchemeModel.tokenUrl`, `IClientModel.testCredentialOptionNames`, `IPropertyModel.isWriteOnly`, `ISdkModel.querySettings` | protocol 40, 41, 51, 47 | — |
| 27 | `IQuerySettingsModel`, `ArrayFormat`, `NestedFormat` | protocol 47 | `QueryArrayFormat` |
| 28 | Runtime `internal/oauth.ts`, `ClientCredentialsTokenManager`, `ClientCredentials`, `authQuery`, `SecurityRequirement`, `QueryFormat` | protocol 42, 44, 48 | `OAuthTokenCache`; protected members; `authQueryParams` |
| 29 | `TypeScriptNamingService.toPageAliasName` | protocol 54 | `toItemsPageName` |
| 30 | Owner strings `F11 (phase 2)`, `F19 (phase 2)` | protocol 43, 49, 50 | `(M3)` |

## Confirmed (2026-11-06)

The user accepted all names as listed. They are recorded in the [decision log, M2](../../06-decisions/decision-log-phase-1-m2.md)
with D79–D84; where a row lists alternatives, the proposed name stands.

## Names added during the foundation tasks (2026-11-06)

Names the foundation implementers added (tasks 2–9) beyond the plans:

- Composition helpers: `createTypeReferenceService`, `createResourceFileParts`, `createTestValueParts`,
  `createProcessControls`, `createSpecLoaderParts`; the second TypeScript module file `typescript-type.module.ts`.
- Interfaces: `ITypeServices`, `IResourceServices`, `IClientModelParts`, `IClientClassParts`.
- Test setup: the Vitest project `unit-process`, the constant `processSpecs`, the spec
  `prism-launch.acceptance.spec.ts`; the exception `MissingTargetWriterException`.
- Skip and deprecation (task 9): `ComponentUseService` (`recordParameterSchema`, `findContentMediaType`,
  `readParameterUse`); walk sets `collapsedVariantPointers`, `parameterContentSchemaPointers`, `allOfOwnerKinds`,
  `pathParameterSchemaPointers`; `NormalizerService.reportMergedUseExtensions` and `isDroppedEffect`;
  `ExtensionScopeService.isUnreadSite`; the constant `useExtensionNames` in `target-inclusion-extensions.constant.ts`;
  `IExtensionScanContext.reportedSchemaFindings`.
- Path parameters (task 7): `PathParameterShapeService.describeComposition`.

**Confirmed (2026-11-06).** The user accepted all of these names as listed.

**Note, 2026-11-07 (protocol task 44, review I2):** row 18 gains the block slots `authFields` (alternative
`credentialFields`) and `authReplay` (alternative `tokenReplay`), both protocol 44. Both are to confirm.

**Note, 2026-11-07 (protocol task 45):** these new names are to confirm:
- `OAuthClientCredentialsService`, with the alternative `ClientCredentialsAuthService`;
- `CredentialReferenceService`, with the alternative `CredentialOptionService`;
- the interface `IClientCredentialsScheme`;
- the model field `ISecuritySchemeModel.rootScopes`, with the alternative `defaultScopes`;
- the generated `#<key>Tokens` manager field.

**Note, 2026-11-07 (protocol task 46, ruling OD-43):** the conformance fixture `auth-oauth`, which
pairs OAuth2 with `KeyAuth`, is to confirm. The alternatives are `auth-client-credentials` and `oauth`.
