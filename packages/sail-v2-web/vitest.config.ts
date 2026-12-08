import path from "node:path"
import { fileURLToPath } from "node:url"
import { defineConfig } from "vite-plus"
import react from "@vitejs/plugin-react"

const packageRoot = path.dirname(fileURLToPath(import.meta.url))
const reactRoot = path.resolve(packageRoot, "node_modules/react")
const reactDomRoot = path.resolve(packageRoot, "node_modules/react-dom")

export default defineConfig({
  plugins: [react()],
  resolve: {
    dedupe: ["react", "react-dom"],
    alias: {
      react: reactRoot,
      "react-dom": reactDomRoot,
    },
  },
  test: {
    environment: "jsdom",
    include: ["src/**/__tests__/**/*.{test,spec}.{ts,tsx}", "test/**/*.test.ts"],
  },
})
