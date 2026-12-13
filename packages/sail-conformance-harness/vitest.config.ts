import { defineConfig } from "vite-plus"

export default defineConfig({
  test: {
    environment: "node",
    globals: true,
    // Playwright specs have their own runner (npm run test:browser:2.2 / test:browser:3.0); e2e/*.test.ts are unit tests.
    exclude: ["**/node_modules/**", "**/dist/**", "e2e/**/*.spec.ts"],
  },
})
