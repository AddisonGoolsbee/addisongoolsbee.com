// @vitest-environment node
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, expect, test } from "vitest";
import { createServer, type ViteDevServer } from "vite";
import { counterDevServer, DEV_PATH, DEV_SEED } from "../../counter/dev.js";
import { counterUrl } from "../../src/utils/counter";

let dir: string;
let server: ViteDevServer;
let base: string;

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), "counter-dev-"));
  server = await createServer({
    configFile: false,
    root: dir,
    logLevel: "silent",
    plugins: [counterDevServer({ dataFile: join(dir, "dev.json") })],
    server: { host: "127.0.0.1", port: 0 },
    optimizeDeps: { disabled: true },
  });
  await server.listen();
  const address = server.httpServer!.address();
  if (!address || typeof address === "string") throw new Error("no address");
  base = `http://127.0.0.1:${address.port}`;
});

afterAll(async () => {
  await server.close();
  rmSync(dir, { recursive: true, force: true });
});

test("the site uses the dev middleware path in dev", () => {
  expect(counterUrl).toBe(DEV_PATH);
});

test("the dev middleware answers get and hit for its own origin", async () => {
  const get = await fetch(`${base}${DEV_PATH}/get/highfive`);
  expect(get.status).toBe(200);
  expect(await get.json()).toEqual({ value: DEV_SEED });

  const hit = await fetch(`${base}${DEV_PATH}/hit/highfive`, { method: "POST", headers: { origin: base } });
  expect(hit.status).toBe(200);
  expect(await hit.json()).toEqual({ value: DEV_SEED + 1 });
  expect(JSON.parse(readFileSync(join(dir, "dev.json"), "utf8")).counters.highfive.hits).toBe(1);
});

test("the dev middleware refuses hits from other origins", async () => {
  for (const origin of ["https://addisongoolsbee.com", "http://evil.example"]) {
    const hit = await fetch(`${base}${DEV_PATH}/hit/highfive`, { method: "POST", headers: { origin } });
    expect(hit.status).toBe(403);
  }
  expect(await (await fetch(`${base}${DEV_PATH}/get/highfive`)).json()).toEqual({ value: DEV_SEED + 1 });
});

test("the dev middleware keeps juggles on their own counter", async () => {
  expect(await (await fetch(`${base}${DEV_PATH}/get/juggle`)).json()).toEqual({ value: DEV_SEED });
  const hit = await fetch(`${base}${DEV_PATH}/hit/juggle`, { method: "POST", headers: { origin: base } });
  expect(await hit.json()).toEqual({ value: DEV_SEED + 1 });
  expect(await (await fetch(`${base}${DEV_PATH}/get/highfive`)).json()).toEqual({ value: DEV_SEED + 1 });
});
