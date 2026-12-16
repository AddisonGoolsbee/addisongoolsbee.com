import type { File, Reporter } from "vitest";
import { relative, resolve } from "node:path";
import { cpus, loadavg } from "node:os";

// Fails a fast tier vitest run when a file outside slow-unit.json took longer than FAST_MS to load
// and run, scaled by load per core, so the fast tier stays fast.
const FAST_MS = 4_000;
const ROOT = resolve(__dirname, "../..");

export default class UnitTierReporter implements Reporter {
  constructor(private full: boolean) {}
  onFinished(files: File[] = []) {
    const slack = Math.max(1, loadavg()[0] / cpus().length);
    const took = files.map((f) => ({ file: relative(ROOT, f.filepath), ms: (f.collectDuration ?? 0) + (f.result?.duration ?? 0) }));
    const over = this.full ? [] : took.filter((t) => t.ms > FAST_MS * slack);
    const slowest = took.sort((a, b) => b.ms - a.ms).slice(0, 5);
    console.log(`slowest files: ${slowest.map((t) => `${t.file} ${(t.ms / 1000).toFixed(1)} s`).join(", ")}`);
    for (const t of over) console.log(`TOO SLOW FOR THE FAST TIER ${(t.ms / 1000).toFixed(1)} s: ${t.file}. Make it faster, or add it to tests/support/slow-unit.json.`);
    if (over.length) process.exitCode = 1;
  }
}
