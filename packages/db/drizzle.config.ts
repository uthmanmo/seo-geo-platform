import { defineConfig } from "drizzle-kit";

// drizzle-kit is used for schema introspection only. Migrations are hand-written SQL in ./migrations
// and applied by src/migrate.ts. Never run `drizzle-kit generate` or `push` against a shared database.
export default defineConfig({
  dialect: "postgresql",
  schema: "./src/schema.ts",
  out: "./tmp/drizzle-introspect",
});
