// Queue errors are logged, not swallowed. pg-boss emits an `error` event for a failed maintenance
// or connection step; with no listener Node would crash the worker, and with an empty listener (the
// old code) nobody would ever learn that the queue was unhealthy. The line goes through the core
// logger, so a connection string or token inside an error message is redacted first.
import { createLogger, type Logger } from "@seo-geo/core";

export function defaultWorkerLogger(): Logger {
  return createLogger({
    sink: (line) => {
      process.stderr.write(`${line}\n`);
    },
    base: { service: "worker" },
  });
}

/** An `error` listener for pg-boss. It never throws, whatever the logger does. */
export function bossErrorListener(logger: Logger): (error: unknown) => void {
  return (error) => {
    try {
      logger.error("queue error", { error });
    } catch {
      // A failing log sink must not take the worker down.
    }
  };
}
