import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: [
      {
        // The generated token CSS is a build output; unit tests that render the layout use a stub.
        find: /^.*packages\/ui\/dist-css\/.*\.css$/,
        replacement: fileURLToPath(new URL("./vitest.css-stub.css", import.meta.url)),
      },
    ],
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./vitest.setup.ts"],
  },
});
