import { defineConfig } from "vitest/config";
import solidPlugin from "vite-plugin-solid";

export default defineConfig({
  plugins: [solidPlugin()],
  test: {
    include: ["tests/unit/**/*.test.{ts,tsx}", "tests/fuzz/**/*.test.ts", "tests/arcade-bots/**/*.test.ts"],
    environment: "jsdom",
    environmentMatchGlobs: [["tests/arcade-bots/**", "node"]],
  },
});
