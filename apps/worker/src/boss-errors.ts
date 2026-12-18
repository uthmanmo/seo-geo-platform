// Keep the queue error signal without exposing driver, connection or job details.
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
  return () => {
    try {
      logger.error("queue error");
    } catch {
      // A failing log sink must not take the worker down.
    }
  };
}
