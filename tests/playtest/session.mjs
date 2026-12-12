import { appendFileSync, existsSync, rmSync, writeFileSync } from "node:fs";
import http from "node:http";
import { join } from "node:path";
import { chromium } from "@playwright/test";

const [dir, base, planet, goal] = process.argv.slice(2);
const ACTS = Number(process.env.PLAYTEST_ACTS ?? 100);
const SHOTS = 55;
const sock = join(dir, "sock");
const log = join(dir, "log.jsonl");
const state = { acts: 0, shots: 0, deaths: 0, reasons: {}, success: false, t: 0, at: null, closest: Infinity, planets: {}, last: null, started: Date.now() };

const browser = await chromium.connect("ws://127.0.0.1:4499/", {
  exposeNetwork: "<loopback>",
  headers: { "x-playwright-launch-options": JSON.stringify({ args: ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"] }) },
});
const page = await browser.newPage({ viewport: { width: 960, height: 600 }, deviceScaleFactor: 1 });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
await page.goto(`${base}/`);
await page.evaluate(() => {
  localStorage.removeItem("galaxy:v1");
  sessionStorage.removeItem("galaxy:here");
});
await page.goto(`${base}/galaxy`);
await page.waitForFunction(() => !!window.__galaxy, null, { timeout: 60_000 });
await page.waitForFunction(() => document.querySelector("[data-testid=galaxy-world]")?.getAttribute("data-mode") === "play", null, { timeout: 60_000 });
await page.evaluate((p) => {
  window.__galaxy.pause(true);
  window.__galaxy.clear();
  window.__galaxy.start(p);
}, planet);

const summary = () => ({ ...state, closest: Number.isFinite(state.closest) ? Math.round(state.closest * 10) / 10 : null, wall: Math.round((Date.now() - state.started) / 1000), errors });
const save = () => writeFileSync(join(dir, "summary.json"), JSON.stringify(summary(), null, 2));

const track = (o) => {
  state.last = { planet: o.planet, pos: o.pos, goal: o.goal };
  state.planets[o.planet] = (state.planets[o.planet] ?? 0) + 1;
  for (const e of o.events) {
    if (!e.startsWith("died:")) continue;
    state.deaths++;
    const why = e.slice(5).replace(/[0-9]+$/, "");
    state.reasons[why] = (state.reasons[why] ?? 0) + 1;
  }
  if (o.goal?.distance !== undefined) state.closest = Math.min(state.closest, o.goal.distance);
  if (o.goal?.lit && !state.success) {
    state.success = true;
    state.t = o.t;
    state.at = state.acts;
  }
  if (!state.success) state.t = o.t;
  o.done = state.success;
  o.actsLeft = ACTS - state.acts;
  return o;
};

const run = async (req) => {
  if (req.cmd === "observe") return track(await page.evaluate((g) => window.__galaxy.observe(g), goal));
  if (req.cmd === "act") {
    if (state.success) return { done: true, note: "goal already lit, stop" };
    if (state.acts >= ACTS) return { error: "out of act calls, stop and report" };
    state.acts++;
    return track(await page.evaluate(([s, g]) => window.__galaxy.act(s, g), [req.steps, goal]));
  }
  if (req.cmd === "shot") {
    if (state.shots >= SHOTS) return { error: "out of screenshots" };
    state.shots++;
    const path = join(dir, `shot-${String(state.shots).padStart(2, "0")}.jpg`);
    await page.screenshot({ path, type: "jpeg", quality: 60 });
    return { path, shotsLeft: SHOTS - state.shots };
  }
  if (req.cmd === "close") return { closing: true };
  return { error: `unknown command ${req.cmd}` };
};

if (existsSync(sock)) rmSync(sock);
let queue = Promise.resolve();
const server = http.createServer((req, res) => {
  let body = "";
  req.on("data", (c) => (body += c));
  req.on("end", () => {
    queue = queue.then(async () => {
      let out;
      let parsed = {};
      try {
        parsed = JSON.parse(body || "{}");
        out = await run(parsed);
      } catch (e) {
        out = { error: String(e?.message ?? e) };
      }
      appendFileSync(log, JSON.stringify({ at: Date.now(), req: parsed, out: out?.error ? out : { planet: out.planet, pos: out.pos, goal: out.goal, events: out.events, path: out.path } }) + "\n");
      save();
      res.setHeader("content-type", "application/json");
      res.end(JSON.stringify(out));
      if (parsed.cmd === "close") shutdown();
    });
  });
});

const shutdown = async () => {
  save();
  server.close();
  await browser.close().catch(() => undefined);
  if (existsSync(sock)) rmSync(sock);
  process.exit(0);
};
process.on("SIGTERM", shutdown);
server.listen(sock, () => {
  save();
  writeFileSync(join(dir, "ready"), "1");
});
