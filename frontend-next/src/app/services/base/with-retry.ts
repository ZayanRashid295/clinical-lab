import { ApiHttpError } from "./api-http-error";

/** Waits between attempts, about two minutes in all: long enough for a server restart. */
const RETRY_DELAYS_MS = [1000, 2000, 4000, 8000, 15000, 30000, 30000, 30000];
const GATEWAY_STATUSES = new Set([502, 503, 504]);

/** The request may not have reached the server, or its answer got lost. */
export function isConnectionError(error: unknown): boolean {
  if (ApiHttpError.is(error)) return error.status === 0 || GATEWAY_STATUSES.has(error.status);
  // fetch() rejects with a TypeError when there is no connection.
  return error instanceof TypeError;
}

/** Waits, but continues straight away when the browser comes back online. */
function pause(ms: number): Promise<void> {
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer);
      window.removeEventListener("online", done);
      resolve();
    };
    const timer = setTimeout(done, ms);
    window.addEventListener("online", done);
  });
}

function withTimeout<T>(run: () => Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new ApiHttpError("The server did not answer in time.", 0)), ms);
  });
  return Promise.race([run(), timeout]).finally(() => clearTimeout(timer));
}

/**
 * Repeats a request that failed because of the connection. Only for requests
 * that are safe to send twice. Any other error is thrown at once.
 *
 * `onWaiting` runs on the first failure and returns a function that takes the
 * message away again.
 */
export async function withRetry<T>(
  run: () => Promise<T>,
  options: { onWaiting?: () => () => void; timeoutMs?: number } = {},
): Promise<T> {
  let stopWaiting: (() => void) | undefined;
  try {
    for (let attempt = 0; ; attempt += 1) {
      try {
        return await (options.timeoutMs ? withTimeout(run, options.timeoutMs) : run());
      } catch (error) {
        if (!isConnectionError(error)) throw error;
        if (attempt >= RETRY_DELAYS_MS.length) {
          throw new ApiHttpError(
            "We couldn’t reach the server. Check your connection and try again.",
            0,
            error,
          );
        }
        stopWaiting ??= options.onWaiting?.();
        await pause(RETRY_DELAYS_MS[attempt]);
      }
    }
  } finally {
    stopWaiting?.();
  }
}
