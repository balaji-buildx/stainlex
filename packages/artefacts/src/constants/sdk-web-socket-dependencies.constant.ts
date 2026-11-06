/**
 * The WebSocket packages a TypeScript SDK with a written websocket method declares, by name, at the
 * exact versions `@stainlex/conformance` pins for the fixture SDKs (OD-23, D78): `ws` as a peer and
 * a devDependency, `@types/ws` as a devDependency (D23, F21). No other SDK declares either.
 *
 * @remarks
 * Declared once here, and `typescript-package-files.service.spec.ts` asserts each value equals the
 * one in `packages/conformance/package.json`, so a fixture compiles and runs against the versions
 * its SDK declares. The peer is the same exact pin (controller ruling for task 77); OA declares the
 * range `^8.18.0` (WS-M2b 7), so widening it is a one-line change here.
 */
export const sdkWebSocketDependencies = {
  '@types/ws': '8.18.2',
  ws: '8.22.0',
};

/** The package a WebSocket SDK declares as a peer dependency: `ws`, which only `ws.ts` imports. */
export const webSocketPeerPackageName = 'ws';
