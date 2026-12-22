// node scripts/perf/measure.mjs <label> [phases...]   phases: idle tiers party skins moon soak toggles (default all but toggles)
// env: PERF_URL (skip build/serve), PERF_CLAP_SECS (60), PERF_SOAK_MIN (8), PERF_OUT (/tmp/perf-out), PERF_PROFILE=1 (unminified build, CPU profile per window)
import { chromium } from "@playwright/test";
import { spawn, execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const [label = "run", ...asked] = process.argv.slice(2);
const phases = asked.length ? asked : ["idle", "tiers", "party", "skins", "moon", "soak"];
const CLAP_SECS = Number(process.env.PERF_CLAP_SECS ?? 60);
const SOAK_MIN = Number(process.env.PERF_SOAK_MIN ?? 8);
const out = join(process.env.PERF_OUT ?? "/tmp/perf-out", label);
mkdirSync(out, { recursive: true });
const probe = readFileSync(join(here, "probe.js"), "utf8");
const PROFILE = process.env.PERF_PROFILE === "1";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let server;
let base = process.env.PERF_URL;
if (!base) {
  const port = Number(process.env.PLAYWRIGHT_PORT ?? 5170) + 2;
  const dist = `/tmp/perf-dist-${label}`;
  execFileSync("vite", ["build", "--outDir", dist, "--emptyOutDir", "--logLevel", "error", ...(PROFILE ? ["--minify", "false"] : [])], { stdio: "inherit" });
  server = spawn("vite", ["preview", "--outDir", dist, "--host", "127.0.0.1", "--port", String(port), "--strictPort"], { stdio: "ignore" });
  base = `http://127.0.0.1:${port}`;
  for (let i = 0; ; i++) {
    try {
      if ((await fetch(base)).ok) break;
    } catch {}
    if (i > 60) throw new Error("preview never came up");
    await sleep(500);
  }
  console.log(`preview pid ${server.pid} on ${base}`);
}

const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROME_PATH,
  args: ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--enable-precise-memory-info", "--autoplay-policy=no-user-gesture-required"],
});
const gpu = await (async () => {
  const p = await browser.newPage();
  const r = await p.evaluate(() => {
    const gl = document.createElement("canvas").getContext("webgl2");
    const ext = gl?.getExtension("WEBGL_debug_renderer_info");
    return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : "none";
  });
  await p.close();
  return r;
})();
console.log(`renderer: ${gpu}`);

const rows = [];
const series = [];

async function open(seed) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await context.addInitScript(probe);
  if (seed !== undefined)
    await context.addInitScript((n) => {
      if (localStorage.getItem("high-fives") !== null) return;
      localStorage.setItem("high-fives", String(n));
      localStorage.setItem("high-fives-seal", ((n + 1) * 7919).toString(36));
    }, seed);
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  const cdp = await context.newCDPSession(page);
  await cdp.send("Performance.enable");
  if (PROFILE) {
    await cdp.send("Profiler.enable");
    await cdp.send("Profiler.setSamplingInterval", { interval: 500 });
  }
  await page.goto(base + "/");
  await page.locator("[data-high-five]").waitFor({ timeout: 30_000 });
  await sleep(3000);
  return { context, page, cdp, errors };
}

async function metrics(s, gc = true) {
  if (gc) await s.cdp.send("HeapProfiler.collectGarbage");
  const { metrics: m } = await s.cdp.send("Performance.getMetrics");
  const get = (k) => m.find((x) => x.name === k)?.value ?? 0;
  return {
    heapMB: +(get("JSHeapUsedSize") / 1e6).toFixed(1),
    cdpNodes: get("Nodes"),
    cdpListeners: get("JSEventListeners"),
    documents: get("Documents"),
    layouts: get("LayoutCount"),
    styles: get("RecalcStyleCount"),
    scriptS: +get("ScriptDuration").toFixed(2),
    taskS: +get("TaskDuration").toFixed(2),
  };
}

async function trace(s, secs) {
  const done = new Promise((r) => s.cdp.once("Tracing.tracingComplete", r));
  await s.cdp.send("Tracing.start", {
    transferMode: "ReturnAsStream",
    traceConfig: { includedCategories: ["devtools.timeline", "disabled-by-default-devtools.timeline", "disabled-by-default-devtools.timeline.stack", "disabled-by-default-devtools.timeline.invalidationTracking", "gpu", "cc", "viz", "toplevel"] },
  });
  await sleep(secs * 1000);
  await s.cdp.send("Tracing.end");
  const { stream } = await done;
  let text = "";
  for (;;) {
    const { data, eof, base64Encoded } = await s.cdp.send("IO.read", { handle: stream });
    text += base64Encoded ? Buffer.from(data, "base64").toString() : data;
    if (eof) break;
  }
  await s.cdp.send("IO.close", { handle: stream });
  const events = JSON.parse(text).traceEvents ?? JSON.parse(text);
  const main = new Map();
  for (const e of events) if (e.name === "TracingStartedInBrowser") for (const f of e.args?.data?.frames ?? []) if (!f.parent) main.set(f.processId, true);
  const byName = new Map();
  const forced = new Map();
  for (const e of events) {
    if (e.ph !== "X" || !e.dur) continue;
    const k = `${e.name}${main.has(e.pid) ? "" : ` [pid ${e.pid}]`}`;
    byName.set(k, (byName.get(k) ?? 0) + e.dur / 1000);
  }
  for (const e of events) {
    const st = e.args?.beginData?.stackTrace ?? e.args?.data?.stackTrace;
    if (!st?.length || !["Layout", "UpdateLayoutTree"].includes(e.name)) continue;
    const top = st[0];
    const k = `${e.name} from ${top.functionName || "(anon)"} ${String(top.url).split("/").pop()}:${top.lineNumber + 1}`;
    const ms = (e.dur ?? 0) / 1000;
    const was = forced.get(k) ?? [0, 0];
    forced.set(k, [was[0] + 1, was[1] + ms]);
  }
  const dirty = new Map();
  let recalcs = 0;
  let elements = 0;
  for (const e of events) {
    if (e.name === "UpdateLayoutTree" && e.ph === "X" && main.has(e.pid)) {
      recalcs++;
      elements += e.args?.elementCount ?? 0;
    }
    if (!/InvalidationTracking$/.test(e.name)) continue;
    const d = e.args?.data ?? {};
    const k = `${e.name.replace("InvalidationTracking", "")} ${d.nodeName ?? "?"} ${d.reason ?? d.changedAttribute ?? d.changedClass ?? d.changedPseudo ?? d.changedId ?? ""}`;
    dirty.set(k, (dirty.get(k) ?? 0) + 1);
  }
  const perSec = (ms) => +(ms / secs).toFixed(1);
  return {
    byName: [...byName.entries()].sort((a, b) => b[1] - a[1]).slice(0, 25).map(([k, ms]) => [k, perSec(ms)]),
    recalcsPerSec: perSec(recalcs),
    elementsPerRecalc: recalcs ? Math.round(elements / recalcs) : 0,
    dirty: [...dirty.entries()].sort((a, b) => b[1] - a[1]).slice(0, 25).map(([k, n]) => [k, perSec(n)]),
    forced: [...forced.entries()].sort((a, b) => b[1][1] - a[1][1]).slice(0, 15).map(([k, [n, ms]]) => [k, +(n / secs).toFixed(1), perSec(ms)]),
  };
}

function selfTimes(profile) {
  const byId = new Map(profile.nodes.map((n) => [n.id, n]));
  const self = new Map();
  const dts = profile.timeDeltas;
  for (let i = 0; i < profile.samples.length; i++) {
    const n = byId.get(profile.samples[i]);
    const f = n.callFrame;
    const key = `${f.functionName || "(anon)"} ${f.url.split("/").pop()}:${f.lineNumber + 1}`;
    self.set(key, (self.get(key) ?? 0) + (dts[i + 1] ?? 0) / 1000);
  }
  return [...self.entries()].sort((a, b) => b[1] - a[1]).slice(0, 25).map(([k, ms]) => [k, Math.round(ms)]);
}

async function clapTrace(s) {
  const clap = clapFor(s.page, 5);
  const t = await trace(s, 4);
  await clap;
  return t;
}

async function center(page) {
  const box = await page.locator("[data-high-five]").boundingBox();
  return [box.x + box.width / 2, box.y + box.height / 2];
}

async function clapFor(page, secs, perSec = 15) {
  const end = Date.now() + secs * 1000;
  let at = await center(page);
  let n = 0;
  while (Date.now() < end) {
    if (n % 15 === 0) at = await center(page);
    await page.mouse.move(at[0], at[1]);
    await page.mouse.down();
    await page.mouse.up();
    n++;
    await sleep(1000 / perSec);
  }
  return n;
}

async function window_(s, name, secs, during) {
  const before = await metrics(s, false);
  await s.page.evaluate(() => window.__perf.reset());
  if (PROFILE) await s.cdp.send("Profiler.start");
  const t0 = Date.now();
  const extra = during ? await during() : (await sleep(secs * 1000), undefined);
  const left = secs * 1000 - (Date.now() - t0);
  if (left > 0) await sleep(left);
  const r = await s.page.evaluate(() => window.__perf.read());
  const hot = PROFILE ? selfTimes((await s.cdp.send("Profiler.stop")).profile) : undefined;
  const after = await metrics(s);
  const row = {
    name,
    ...r,
    mainBusyPct: +((100 * (after.taskS - before.taskS)) / r.secs).toFixed(0),
    scriptPct: +((100 * (after.scriptS - before.scriptS)) / r.secs).toFixed(0),
    ...after,
    claps: extra,
    errors: s.errors.length,
    hot,
  };
  rows.push(row);
  console.log(
    `${name.padEnd(36)} fps ${String(row.fps).padStart(5)} p50 ${row.p50} p95 ${row.p95} max ${row.max} jank ${row.janky} long ${row.longMs}ms busy ${row.mainBusyPct}% heap ${row.heapMB}MB nodes ${row.nodes} gl ${row.glAlive}/${row.contexts.webgl} raf/s ${row.rafPerSec} links ${row.programsLinked} ivl ${row.intervals} lis ${row.globalListenerTotal}/${row.cdpListeners}`,
  );
  return row;
}

async function climbTo(s) {
  const at = await center(s.page);
  await s.page.mouse.click(at[0], at[1]);
  await sleep(4000);
}

const TIERS = [
  ["fresh", undefined],
  ["plant 25", 24],
  ["jukebox 100", 99],
  ["party unlocked 400", 399],
  ["speed clapper 1600", 1599],
  ["auto clapper 6400", 6399],
  ["skins 25600", 25_599],
];

async function moonTrip(s) {
  await s.page.evaluate(() => {
    history.pushState({}, "", "/moon");
    dispatchEvent(new PopStateEvent("popstate", { state: {} }));
  });
  await s.page.getByTestId("moon-world").waitFor({ timeout: 30_000 });
  await s.page.waitForFunction(() => document.querySelector("[data-testid=moon-world]")?.getAttribute("data-ready") === "1", null, { timeout: 60_000 });
  await sleep(8000);
  await s.page.keyboard.press("Escape");
  await s.page.getByTestId("moon-home").click();
  await s.page.locator("[data-high-five]").waitFor({ timeout: 30_000 });
  await s.page.waitForFunction(() => !document.querySelector(".sky[data-enter]"), null, { timeout: 30_000 });
  await sleep(3000);
}

async function partyOn(s, on) {
  const tab = s.page.locator(".navbarButton", { hasText: "party" });
  const active = await tab.evaluate((el) => el.classList.contains("active"));
  if (active !== on) await tab.click();
  await sleep(on ? 4000 : 3000);
}

const run = {
  async diag() {
    const seed = Number(process.env.PERF_SEED ?? 0) || undefined;
    const s = await open(seed);
    if (seed) await climbTo(s);
    if (process.env.PERF_PARTY === "1") await partyOn(s, true);
    await window_(s, "diag idle", 5);
    await window_(s, "diag clapping 30s", 30, () => clapFor(s.page, 30));
    await window_(s, "diag after clapping", 10);
    await window_(s, "diag after clapping 2", 10);
    if (process.env.PERF_TRACE === "1") {
      const t = await trace(s, 4);
      writeFileSync(join(out, "trace-after-clapping.json"), JSON.stringify(t, null, 2));
      const c = await clapTrace(s);
      writeFileSync(join(out, "trace-clapping.json"), JSON.stringify(c, null, 2));
    }
    await s.context.close();
  },
  async idle() {
    const s = await open();
    await window_(s, "home idle fresh", 30);
    await s.context.close();
  },
  async tiers() {
    for (const [name, seed] of TIERS) {
      const s = await open(seed);
      if (seed !== undefined) await climbTo(s);
      await window_(s, `${name} idle`, 10);
      await window_(s, `${name} clapping ${CLAP_SECS}s`, CLAP_SECS, () => clapFor(s.page, CLAP_SECS));
      await window_(s, `${name} after clapping`, 10);
      await s.context.close();
    }
  },
  async party() {
    const s = await open(399);
    await climbTo(s);
    await partyOn(s, true);
    await window_(s, "party idle", 20);
    await window_(s, "party clapping 30s", 30, () => clapFor(s.page, 30));
    await partyOn(s, false);
    await window_(s, "party off idle", 10);
    for (let i = 0; i < 4; i++) {
      await partyOn(s, true);
      await partyOn(s, false);
    }
    await window_(s, "after 5 party toggles idle", 10);
    await s.context.close();
  },
  async toggles() {
    const s = await open(399);
    await climbTo(s);
    const tab = s.page.locator(".navbarButton", { hasText: "party" });
    const links = async () => (await s.page.evaluate(() => window.__perf.read())).programsLinked;
    const gl = async () => (await s.page.evaluate(() => window.__perf.read())).contexts.webgl;
    const n = Number(process.env.PERF_TOGGLES ?? 3);
    for (let i = 1; i <= n; i++) {
      for (const [part, secs, during] of [
        ["on, first 5s", 5, () => tab.click()],
        ["on, 5s to 30s (disco, tiles)", 25],
        ["off", 4, () => tab.click()],
      ]) {
        const [l0, g0] = [await links(), await gl()];
        const row = await window_(s, `toggle ${i} ${part}`, secs, during);
        row.linksDelta = row.programsLinked - l0;
        row.glMade = row.contexts.webgl - g0;
        console.log(`  links +${row.linksDelta}  gl contexts made +${row.glMade}  long tasks ${row.longCount} (${row.longMs} ms, max ${row.longMax} ms)`);
      }
    }
    await s.context.close();
  },
  async skins() {
    const s = await open(25_599);
    await climbTo(s);
    await s.page.getByTestId("auto-clapper").click();
    for (const effect of ["sparks", "petals", "stars", "bubbles", "shards", "notes", "confetti"]) {
      await s.page.getByTestId(`clap-effect-${effect}`).click();
      await window_(s, `skin ${effect} clapping 20s`, 20, () => clapFor(s.page, 20));
    }
    await window_(s, "skins after idle", 10);
    await s.context.close();
  },
  async moon() {
    const s = await open();
    await window_(s, "home before moon", 10);
    for (let i = 1; i <= 3; i++) {
      await moonTrip(s);
      await window_(s, `home after moon trip ${i}`, 10);
    }
    await s.context.close();
  },
  async soak() {
    const s = await open(25_599);
    await climbTo(s);
    await window_(s, "soak start idle", 10);
    await window_(s, "soak start clapping", 15, () => clapFor(s.page, 15));
    const t0 = Date.now();
    let minute = 0;
    while (Date.now() - t0 < SOAK_MIN * 60_000) {
      minute++;
      await clapFor(s.page, 20);
      await partyOn(s, true);
      await clapFor(s.page, 10);
      await partyOn(s, false);
      if (minute % 3 === 0) await moonTrip(s);
      const m = await metrics(s);
      const r = await s.page.evaluate(() => window.__perf.read());
      series.push({ minute, ...m, nodes: r.nodes, glAlive: r.glAlive, gl: r.contexts.webgl, intervals: r.intervals, listeners: r.globalListenerTotal, audio: r.audioContexts });
      console.log(`soak min ${minute}: heap ${m.heapMB}MB nodes ${r.nodes}/${m.cdpNodes} listeners ${r.globalListenerTotal}/${m.cdpListeners} gl ${r.glAlive}/${r.contexts.webgl} ivl ${r.intervals}`);
    }
    await window_(s, `soak end idle (${SOAK_MIN} min)`, 10);
    await window_(s, `soak end clapping (${SOAK_MIN} min)`, 15, () => clapFor(s.page, 15));
    const final = await s.page.evaluate(() => window.__perf.read());
    writeFileSync(join(out, "soak-final.json"), JSON.stringify(final, null, 2));
    await s.context.close();
  },
};

try {
  for (const p of phases) await run[p]();
} finally {
  writeFileSync(join(out, "rows.json"), JSON.stringify({ renderer: gpu, rows, series }, null, 2));
  await browser.close();
  if (server) server.kill();
}
