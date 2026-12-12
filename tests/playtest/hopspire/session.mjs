import { appendFileSync, existsSync, rmSync, writeFileSync } from "node:fs";
import http from "node:http";
import { join } from "node:path";
import { chromium } from "@playwright/test";

const [dir, base, start, goal] = process.argv.slice(2);
const [sx, sy] = start.split(",").map(Number);
const goalY = Number(goal);
const ACTS = Number(process.env.PLAYTEST_ACTS ?? 80);
const SHOTS = 40;
const sock = join(dir, "sock");
const log = join(dir, "log.jsonl");
const state = { acts: 0, shots: 0, falls: 0, drops: [], success: false, best: sy, t: 0, at: null, started: Date.now(), last: null };

const browser = await chromium.connect("ws://127.0.0.1:4499/", {
  exposeNetwork: "<loopback>",
  headers: { "x-playwright-launch-options": JSON.stringify({ args: ["--no-sandbox"] }) },
});
const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
await page.goto(`${base}/`);
await page.evaluate(() => localStorage.removeItem("arcade:hopspire:run"));
await page.goto(`${base}/arcade?solo=hopspire`);
await page.waitForFunction(() => !!window.__hopspire, null, { timeout: 60_000 });
await page.evaluate(([x, y]) => {
  window.__hopspire.pause(true);
  window.__hopspire.place(x, y);
  window.__hopspire.act([{ aim: 0, hold: true, ms: 300 }]);
}, [sx, sy]);
const stage = page.getByTestId("arcade-stage");

const summary = () => ({ ...state, wall: Math.round((Date.now() - state.started) / 1000), errors });
const save = () => writeFileSync(join(dir, "summary.json"), JSON.stringify(summary(), null, 2));

const track = (o) => {
  state.last = { height: o.height, foot: o.foot, section: o.section };
  for (const e of o.events) {
    const m = e.match(/^fell (\d+)m/);
    if (m) {
      state.falls++;
      state.drops.push(Number(m[1]));
    }
  }
  if (o.state === "planted" || o.events.some((e) => e.startsWith("planted") || e === "hopped")) state.best = Math.max(state.best, o.height);
  if (!state.success && (o.done || (o.state === "planted" && o.height >= goalY - 0.1))) {
    state.success = true;
    state.at = state.acts;
    state.t = o.t;
  }
  if (!state.success) state.t = o.t;
  o.goal = { height: goalY, above: Math.round((goalY - o.height) * 10) / 10 };
  o.done = state.success;
  o.actsLeft = ACTS - state.acts;
  return o;
};

const run = async (req) => {
  if (req.cmd === "observe") return track(await page.evaluate(() => window.__hopspire.observe()));
  if (req.cmd === "act") {
    if (state.success) return { done: true, note: "goal reached, stop" };
    if (state.acts >= ACTS) return { error: "out of act calls, stop and report" };
    if (!Array.isArray(req.steps)) return { error: "steps must be a JSON array" };
    state.acts++;
    return track(await page.evaluate((s) => window.__hopspire.act(s), req.steps));
  }
  if (req.cmd === "shot") {
    if (state.shots >= SHOTS) return { error: "out of screenshots" };
    state.shots++;
    const path = join(dir, `shot-${String(state.shots).padStart(2, "0")}.jpg`);
    await stage.screenshot({ path, type: "jpeg", quality: 70 });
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
      appendFileSync(log, JSON.stringify({ at: Date.now(), req: parsed, out: out?.error ? out : { height: out.height, foot: out.foot, state: out.state, events: out.events, path: out.path } }) + "\n");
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
