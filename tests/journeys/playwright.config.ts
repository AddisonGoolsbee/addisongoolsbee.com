import { defineConfig } from "@playwright/test";
import base from "../../playwright.config";

const root = process.cwd();
const FULL = `${process.env.HOME}/packages/playtest-browsers`;

export default defineConfig({
  ...base,
  timeout: 600_000,
  reporter: [["list"], [`${root}/tests/support/speed-reporter.ts`]],
  webServer: (Array.isArray(base.webServer) ? base.webServer : []).map((w) => ({ ...w, cwd: root })),
  use: {
    ...base.use,
    launchOptions: {
      executablePath: `${FULL}/chrome-linux64/chrome`,
      env: { ...process.env, LD_PRELOAD: `${FULL}/libstub.so` } as Record<string, string>,
      args: ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"],
    },
  },
  projects: [{ name: "journeys", testDir: `${root}/tests/journeys`, use: { viewport: { width: 1280, height: 800 }, video: "on", trace: "off" } }],
});
