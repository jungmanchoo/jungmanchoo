import { defineConfig } from "vitest/config";

export default defineConfig({
  // GitHub Actions에서는 테스트가 함께 돌아 느리므로 기본값(5초)을 넘길 때가 있다. clerk와 같은 30초로 둔다.
  test: { globalSetup: "test/start-db.ts", testTimeout: 30_000, hookTimeout: 30_000 },
});
