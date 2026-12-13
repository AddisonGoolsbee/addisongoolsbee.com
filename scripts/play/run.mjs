#!/usr/bin/env node
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync, openSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { launch, session, warm, DESKTOP, PHONE } from "./harness.mjs";

const argv = process.argv.slice(2);
const opts = Object.fromEntries(argv.filter((a) => a.startsWith("--")).map((a) => a.slice(2).split("=")));
const specs = argv.filter((a) => !a.startsWith("--"));
const out = resolve(opts.out ?? "/tmp/playtest/run");
const port = Number(process.env.PLAYWRIGHT_PORT ?? 4780) + 2;
const base = `http://127.0.0.1:${port}`;
const parallel = Number(opts.parallel ?? 1);
mkdirSync(out, { recursive: true });

const serverLog = openSync(join(out, "vite.log"), "w");
const server = spawn("vite", ["--config", "scripts/play/vite.play.config.ts", "--host", "127.0.0.1", "--port", String(port), "--strictPort"], {
  stdio: ["ignore", serverLog, serverLog],
});
console.log(`vite pid ${server.pid} on ${port}`);
const stop = () => {
  if (server.exitCode === null) {
    console.log(`stopping vite pid ${server.pid}`);
    server.kill("SIGTERM");
  }
};
process.on("exit", stop);
process.on("SIGINT", () => process.exit(130));
process.on("SIGTERM", () => process.exit(143));

for (let i = 0; i < 120; i++) {
  try {
    const r = await fetch(base);
    if (r.ok) break;
  } catch {}
  await new Promise((r) => setTimeout(r, 1000));
}

const load = (await import("node:os")).loadavg();
const browser = await launch();
const jobs = [];
for (const spec of specs) {
  const [file, variant] = spec.split(":");
  const mod = await import(pathToFileURL(resolve("scripts/play/sessions", file + ".mjs")).href);
  const list = mod.sessions ?? [{ name: file, run: mod.default, device: mod.device }];
  for (const s of list) if (!variant || s.name === variant) jobs.push(s);
}
if (opts.warm !== "0") {
  const t = Date.now();
  await warm(browser, base, (opts.warmPaths ?? "/,/moon").split(","));
  console.log(`warm ${((Date.now() - t) / 1000).toFixed(0)}s`);
}
const summary = { load, started: new Date().toISOString(), sessions: [] };
const queue = [...jobs];
await Promise.all(
  Array.from({ length: parallel }, async () => {
    while (queue.length) {
      const s = queue.shift();
      const device = s.device === "phone" ? PHONE : s.device ?? DESKTOP;
      const log = await session(browser, { name: s.name, out, base, device, audio: !!s.audio, frameEvery: s.frameEvery ?? 1000 }, s.run);
      summary.sessions.push({ name: s.name, seconds: log.seconds, fps: log.fpsSummary, console: log.console.length, errors: log.errors.length, failure: !!log.failure });
    }
  }),
);
summary.loadAfter = (await import("node:os")).loadavg();
writeFileSync(join(out, "summary.json"), JSON.stringify(summary, null, 1));
await browser.close();
stop();
console.log(JSON.stringify(summary));
