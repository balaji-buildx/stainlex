/**
 * The runtime dependencies a TypeScript SDK with a written verified webhook-unwrap method declares
 * (F17, F21): `standardwebhooks`, at the reference SDK's caret range (lithic-node v0.143.0
 * `package.json`, LI-M2b 2; the OD-27 rule for a published library's range). No other SDK declares
 * it.
 *
 * @remarks
 * Declared once here. stainlex installs the package itself at the exact OD-23 pin, 1.1.1, in
 * `@stainlex/conformance` for the fixtures (D78) and at the root for the check toolchain (OD-28);
 * `typescript-package-files.service.spec.ts` asserts that both pins satisfy this range.
 */
export const sdkWebhookDependencies = {
  standardwebhooks: '^1.0.0',
};
