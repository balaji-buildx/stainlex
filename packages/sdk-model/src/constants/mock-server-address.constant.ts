/**
 * The host every generated SDK's mock server listens on. It is the loopback address, so a test
 * server is never exposed beyond the machine (F35).
 */
export const mockServerHost = '127.0.0.1';

/**
 * The port a generated SDK's mock server listens on by default (F35).
 */
export const mockServerPort = 4010;

/**
 * The origin the generated endpoint tests send requests to unless `TEST_API_BASE_URL` names another.
 *
 * @remarks
 * Declared once here, beside the other SDK-wide defaults, because three things must agree on it:
 * the endpoint tests the target writer generates, the `scripts/mock` and `scripts/test` the artefacts
 * write, and the mock server adapter that binds the host. This package is the lowest one that the
 * writer, the artefacts and the mock server may all import.
 */
export const mockServerBaseUrl = `http://${mockServerHost}:${mockServerPort}`;

/**
 * The environment variable that points the generated endpoint tests at a server other than
 * {@link mockServerBaseUrl} (F35).
 *
 * @remarks
 * The generated tests read it, and the pipeline sets it when it runs a target's tests against a
 * mock server it started itself on a free port.
 */
export const testBaseUrlVariable = 'TEST_API_BASE_URL';
