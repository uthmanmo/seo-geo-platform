import { EnvValidationError, loadEnv } from "./env.js";

// App boot guard: exits 1 with variable names only when the environment is invalid.
try {
  const env = loadEnv();
  const on = Object.entries(env.features)
    .filter(([, enabled]) => enabled)
    .map(([name]) => name);
  console.log(
    `env ok (NODE_ENV=${env.NODE_ENV}, optional integrations on: ${on.length > 0 ? on.join(", ") : "none"})`,
  );
} catch (e) {
  if (e instanceof EnvValidationError) {
    console.error(e.message);
    process.exit(1);
  }
  throw e;
}
