/**
 * The SDK languages `buildStainlessRepository` can write: TypeScript, its default, and Go, whose
 * tests the parity check can run (M7 task 631: TypeScript has no product suite yet).
 */
export type StainlessTestSdk = 'typescript' | 'go';
