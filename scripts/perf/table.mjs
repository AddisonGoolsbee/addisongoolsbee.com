// node scripts/perf/table.mjs /tmp/perf-out/before /tmp/perf-out/after   prints a markdown before/after table
import { readFileSync } from "node:fs";
import { join } from "node:path";

const [a, b] = process.argv.slice(2).map((dir) => JSON.parse(readFileSync(join(dir, "rows.json"), "utf8")));
const after = new Map(b.rows.map((r) => [r.name, r]));
const cell = (x, y, unit = "") => (y === undefined ? `${x}${unit}` : `${x}${unit} → ${y}${unit}`);
console.log(`Renderer: ${a.renderer}\n`);
console.log("| Window | fps | p50 frame | p95 frame | frames > 34 ms | long tasks | main busy | heap | RAF calls/s |");
console.log("|---|---|---|---|---|---|---|---|---|");
for (const r of a.rows) {
  const s = after.get(r.name) ?? {};
  console.log(
    `| ${r.name} | ${cell(r.fps, s.fps)} | ${cell(r.p50, s.p50, " ms")} | ${cell(r.p95, s.p95, " ms")} | ${cell(r.janky, s.janky)} | ${cell(r.longMs, s.longMs, " ms")} | ${cell(r.mainBusyPct, s.mainBusyPct, "%")} | ${cell(r.heapMB, s.heapMB, " MB")} | ${cell(r.rafPerSec, s.rafPerSec)} |`,
  );
}
if (a.series.length || b.series.length) {
  console.log("\n| Soak minute | heap | DOM nodes (doc / all) | listeners (global / all) | GL contexts (alive / made) |");
  console.log("|---|---|---|---|---|");
  const n = Math.max(a.series.length, b.series.length);
  for (let i = 0; i < n; i++) {
    const x = a.series[i];
    const y = b.series[i];
    const f = (s) => (s ? [`${s.heapMB} MB`, `${s.nodes} / ${s.cdpNodes}`, `${s.listeners} / ${s.cdpListeners}`, `${s.glAlive} / ${s.gl}`] : ["", "", "", ""]);
    const [p, q] = [f(x), f(y)];
    console.log(`| ${i + 1} | ${p.map((v, k) => `${v || "-"} → ${q[k] || "-"}`).join(" | ")} |`);
  }
}
