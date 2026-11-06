/**
 * The close codes of RFC 6455 §7.4.1 after which a connection with a `reconnect` option reconnects:
 * going away (1001), no status (1005), abnormal closure (1006), server error (1011), service restart
 * (1012), try again later (1013) and TLS handshake failure (1015). Every other code, normal closure
 * (1000) included, closes for good.
 */
const reconnectCloseCodes: ReadonlySet<number> = new Set([1001, 1005, 1006, 1011, 1012, 1013, 1015]);

/**
 * Whether a socket that closed with `code` may be reconnected.
 */
export const isReconnectCloseCode = (code: number): boolean => reconnectCloseCodes.has(code);
