/** The one path `monitor serve` answers, with the `POST` method (F48, M16 design §8). */
export const monitorServeRunPath = '/run';

/** The address `monitor serve` binds: every interface, because Cloud Run reaches the container from outside it (G16). */
export const monitorServeAllInterfaces = '0.0.0.0';

/** What a `429` says: a run is already in flight, so this call ran nothing. */
export const monitorServeSingleFlightMessage = 'A run is already in flight.';

/** What a `500` says; never the error's own text, which could carry a secret. */
export const monitorServeRunFailedMessage = 'The run failed.';
