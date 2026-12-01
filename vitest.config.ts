import { defineConfig } from "vite-plus"

export default defineConfig({
  test: {
    exclude: ["**/tests/**", "**/tests/e2e/**", "**/node_modules/**", "**/dist/**"],
    // Off by default to keep local runs fast; CI runs `npm test -- --run --coverage`.
    coverage: {
      provider: "v8",
      include: ["packages/*/src/**/*.{ts,tsx}"],
      exclude: [
        "**/*.test.{ts,tsx}",
        "**/__tests__/**",
        "**/*.d.ts",
        // Cucumber/c8 covers this package; CI merges that LCOV into coverage/lcov.info
        // via scripts/merge-coverage.mjs (Vitest can't execute Cucumber).
        "packages/sail-headless-agent/**",
        // Turned off on this branch; still in-tree for salvage, but not product coverage.
        "packages/sail-v2-web/**",
      ],
      reporter: ["text-summary", "lcov"],
      // Floor for the Vitest-visible tree only. Cucumber coverage is merged afterward
      // for Codecov. Raise these as Vitest coverage grows.
      // New code is held to 80% separately by the Codecov patch check (codecov.yml).
      thresholds: { statements: 15, branches: 12, functions: 13, lines: 14 },
    },
    projects: [
      "packages/sail-env/vitest.config.ts",
      "packages/sail-browser-agent/vitest.config.ts",
      "packages/sail-platform/vitest.config.ts",
      "packages/sail-platform-browser/vitest.config.ts",
      "packages/sail-extension/vitest.config.ts",
      "packages/sail-extension-server/vitest.config.ts",
      "packages/sail-finance/vitest.config.ts",
      "packages/sail-one/vitest.config.ts",
      "packages/sail-conformance-harness/vitest.config.ts",
    ],
  },
})
