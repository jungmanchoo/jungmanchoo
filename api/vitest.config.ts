import { defineConfig } from "vitest/config";

export default defineConfig({
  test: { globalSetup: "test/start-db.ts", hookTimeout: 30_000 },
});
