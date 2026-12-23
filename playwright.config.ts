import { defineConfig } from "@playwright/test";
import { fit, freeCores } from "./tests/support/capacity";
import { full } from "./tests/support/tiers";

// workers load this config too, with their own argv, and inherit FULL from the runner
if (!process.env.TEST_WORKER_INDEX && full()) process.env.FULL = "1";

const PORT = Number(process.env.PLAYWRIGHT_PORT ?? 4391);
const ISOLATION_PORT = PORT + 1;
const chromePath = process.env.PLAYWRIGHT_CHROME_PATH;
// GPU=1 (notes tools/gpu-run, on Local 2) draws WebGL on the Mac GPU instead of SwiftShader
const gl = process.env.GPU ? ["--use-angle=metal", "--enable-gpu"] : ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"];

const desktop = { viewport: { width: 1440, height: 900 } };

export default defineConfig({
  forbidOnly: !!process.env.CI,
  fullyParallel: true,
  // a worker uses about 2.5 cores with WebGL draws skipped
  workers: process.env.CI ? 1 : fit(freeCores() / 2.5, 2, 12),
  reporter: [[process.env.CI ? "github" : "list"], ["./tests/support/speed-reporter.ts"]],
  timeout: 30_000,
  expect: { timeout: 7_000 },
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    browserName: "chromium",
    launchOptions: {
      ...(chromePath ? { executablePath: chromePath } : {}),
      args: ["--no-sandbox", ...gl],
    },
    trace: "retain-on-failure",
  },
  webServer: [
    {
      command: `vite --config vite.test.config.ts --host 127.0.0.1 --port ${PORT} --strictPort`,
      url: `http://127.0.0.1:${PORT}`,
      reuseExistingServer: false,
      timeout: 60_000,
    },
    {
      command: `vite --config vite.isolation.config.ts --host 127.0.0.1 --port ${ISOLATION_PORT} --strictPort`,
      url: `http://127.0.0.1:${ISOLATION_PORT}`,
      reuseExistingServer: false,
      timeout: 60_000,
    },
  ],
  projects: [
    {
      name: "e2e",
      testDir: "tests/e2e",
      use: desktop,
    },
    {
      name: "visual-live",
      testDir: "tests/visual",
      testMatch: "live.spec.ts",
      snapshotPathTemplate: "{testDir}/baselines/live/{arg}{ext}",
      use: desktop,
    },
    {
      name: "visual-past",
      testDir: "tests/visual",
      testMatch: "past-versions.spec.ts",
      snapshotPathTemplate: "{testDir}/baselines/past-versions/{arg}{ext}",
      use: desktop,
    },
    {
      name: "visual-isolation",
      testDir: "tests/visual",
      testMatch: "isolation.spec.ts",
      snapshotPathTemplate: "{testDir}/baselines/past-versions/{arg}{ext}",
      use: { ...desktop, baseURL: `http://127.0.0.1:${ISOLATION_PORT}` },
    },
    {
      name: "secrets",
      testDir: "tests/secrets",
      use: desktop,
    },
    {
      name: "journeys",
      testDir: "tests/journeys",
      testMatch: "*.journey.ts",
      timeout: 60_000,
      use: {
        viewport: { width: 1280, height: 800 },
        launchOptions: {
          executablePath: process.env.JOURNEY_CHROME,
          env: { ...process.env, LD_PRELOAD: process.env.JOURNEY_PRELOAD ?? "" },
          args: ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"],
        },
      },
    },
  ],
});
