import { defineConfig } from "vitest/config";
import solidPlugin from "vite-plugin-solid";
import { fit, freeCores } from "./tests/support/capacity";
import slow from "./tests/support/slow-unit.json";
import UnitTierReporter from "./tests/support/unit-tier-reporter";

// naming files on the command line runs them whatever their tier
const named = process.argv.slice(process.argv.indexOf("run") + 1).some((a) => !a.startsWith("-"));
const full = !!process.env.FULL || named;

export default defineConfig({
  plugins: [solidPlugin()],
  test: {
    include: ["tests/unit/**/*.test.{ts,tsx}", "tests/fuzz/**/*.test.ts", "tests/arcade-bots/**/*.test.ts"],
    // the default run is the fast tier: files in slow-unit.json run only with FULL=1 or when named.
    // DOM tests opt in with @vitest-environment jsdom
    exclude: full ? [] : slow,
    reporters: ["default", new UnitTierReporter(full)],
    environment: "node",
    maxThreads: fit(freeCores(), 2, 16),
    minThreads: 1,
  },
});
