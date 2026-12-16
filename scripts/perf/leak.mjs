// node scripts/perf/leak.mjs [trips]   takes a heap snapshot after N moon trips and prints retainer paths of detached DOM
// env: PERF_URL (skip build/serve), PLAYWRIGHT_PORT
import { chromium } from "@playwright/test";
import { spawn, execFileSync } from "node:child_process";

const trips = Number(process.argv[2] ?? 2);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let server;
let base = process.env.PERF_URL;
if (!base) {
  const port = Number(process.env.PLAYWRIGHT_PORT ?? 5170) + 3;
  execFileSync("vite", ["build", "--outDir", "/tmp/perf-dist-leak", "--emptyOutDir", "--logLevel", "error", "--minify", "false"], { stdio: "inherit" });
  server = spawn("vite", ["preview", "--outDir", "/tmp/perf-dist-leak", "--host", "127.0.0.1", "--port", String(port), "--strictPort"], { stdio: "ignore" });
  base = `http://127.0.0.1:${port}`;
  for (let i = 0; !(await fetch(base).then((r) => r.ok, () => false)); i++) {
    if (i > 60) throw new Error("preview never came up");
    await sleep(500);
  }
}
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROME_PATH, args: ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const cdp = await page.context().newCDPSession(page);
  await page.goto(base + "/");
  await page.locator("[data-high-five]").waitFor();
  for (let i = 0; i < trips; i++) {
    await page.evaluate(() => {
      history.pushState({}, "", "/moon");
      dispatchEvent(new PopStateEvent("popstate", { state: {} }));
    });
    await page.waitForFunction(() => document.querySelector("[data-testid=moon-world]")?.getAttribute("data-ready") === "1", null, { timeout: 60_000 });
    await sleep(3000);
    await page.getByTestId("moon-home").click();
    await page.locator("[data-high-five]").waitFor();
    await page.waitForFunction(() => !document.querySelector(".sky[data-enter]"));
    await sleep(2000);
  }
  await cdp.send("HeapProfiler.enable");
  await cdp.send("HeapProfiler.collectGarbage");
  let chunks = [];
  cdp.on("HeapProfiler.addHeapSnapshotChunk", (e) => chunks.push(e.chunk));
  await cdp.send("HeapProfiler.takeHeapSnapshot", { reportProgress: false });
  const snap = JSON.parse(chunks.join(""));
  chunks = null;
  const { node_fields, edge_fields, node_types, edge_types } = snap.snapshot.meta;
  const NF = node_fields.length;
  const EF = edge_fields.length;
  const nType = node_fields.indexOf("type");
  const nName = node_fields.indexOf("name");
  const nEdges = node_fields.indexOf("edge_count");
  const nSize = node_fields.indexOf("self_size");
  const eType = edge_fields.indexOf("type");
  const eName = edge_fields.indexOf("name_or_index");
  const eTo = edge_fields.indexOf("to_node");
  const types = node_types[nType];
  const etypes = edge_types[eType];
  const { nodes, edges, strings } = snap;
  const count = nodes.length / NF;
  const first = new Uint32Array(count + 1);
  for (let i = 0, e = 0; i < count; i++) {
    first[i] = e;
    e += nodes[i * NF + nEdges] * EF;
  }
  first[count] = edges.length;
  const name = (i) => strings[nodes[i * NF + nName]];
  const nDetached = node_fields.indexOf("detachedness");
  const isDetached = (i) => (nDetached >= 0 ? nodes[i * NF + nDetached] === 2 : name(i).startsWith("Detached "));
  const detached = new Map();
  for (let i = 0; i < count; i++) {
    if (!isDetached(i)) continue;
    const n = name(i);
    detached.set(n, (detached.get(n) ?? 0) + 1);
  }
  console.log("detached by kind:", [...detached.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12));
  const parent = new Int32Array(count).fill(-1);
  const via = new Int32Array(count).fill(-1);
  const seen = new Uint8Array(count);
  const queue = [0];
  seen[0] = 1;
  for (let q = 0; q < queue.length; q++) {
    const i = queue[q];
    for (let e = first[i]; e < first[i + 1]; e += EF) {
      const t = etypes[edges[e + eType]];
      if (t === "weak" || t === "shortcut") continue;
      const to = edges[e + eTo] / NF;
      if (seen[to]) continue;
      seen[to] = 1;
      parent[to] = i;
      via[to] = e;
      queue.push(to);
    }
  }
  const label = (e) => {
    const t = etypes[edges[e + eType]];
    const v = edges[e + eName];
    return t === "element" || t === "hidden" ? `[${v}]` : String(strings[v]).slice(0, 60);
  };
  const roots = [];
  for (let i = 0; i < count; i++) {
    if (!isDetached(i) || !seen[i]) continue;
    const p = parent[i];
    if (p >= 0 && isDetached(p)) continue;
    roots.push(i);
  }
  console.log(`${roots.length} detached subtree roots reachable from GC roots`);
  const paths = new Map();
  for (const i of roots) {
    const path = [];
    for (let n = i; n > 0 && path.length < 14; n = parent[n]) path.push(`${types[nodes[n * NF + nType]] === "object" ? name(n).slice(0, 50) : types[nodes[n * NF + nType]]}${via[n] >= 0 ? ` .${label(via[n])}` : ""}`);
    const k = path.join(" <- ");
    paths.set(k, (paths.get(k) ?? 0) + 1);
  }
  for (const [k, n] of [...paths.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12)) console.log(`\n${n}x ${k}`);
} finally {
  await browser.close();
  if (server) server.kill();
}
