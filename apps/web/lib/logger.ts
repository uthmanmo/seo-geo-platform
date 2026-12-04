import { createLogger, type Logger } from "@seo-geo/core";

/** The web process logger: JSON lines on stdout, redacted, level from LOG_LEVEL (default info). */
export const logger: Logger = createLogger({
  sink: (line) => {
    process.stdout.write(`${line}\n`);
  },
  level: ((): "debug" | "info" | "warn" | "error" => {
    const level = process.env.LOG_LEVEL;
    return level === "debug" || level === "warn" || level === "error" ? level : "info";
  })(),
  base: { service: "web" },
});
