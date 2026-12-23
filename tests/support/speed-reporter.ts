import type { FullResult, Reporter, TestCase, TestResult } from "@playwright/test/reporter";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { cpus, loadavg } from "node:os";
import { FAST_MS, SLOW, SLOW_LIST, keyOf } from "./tiers";

// Prints the slowest tests after every run. In a fast tier run it fails the run when a passing e2e
// test outside slow-e2e.json took longer than FAST_MS, scaled by load per core as it ended, so the fast tier
// stays fast. CI runners are slower than the hosts this was measured on, so CI only reports.
export default class SpeedReporter implements Reporter {
  private runs: { key: string; project: string; ms: number; status: string; slack: number }[] = [];
  onTestEnd(test: TestCase, result: TestResult) {
    const [, project, , ...titles] = test.titlePath();
    this.runs.push({ key: keyOf(project, test.location.file, titles), project, ms: result.duration, status: result.status, slack: Math.max(1, loadavg()[0] / cpus().length) });
  }

  async onEnd(result: FullResult) {
    const slowest = [...this.runs].sort((a, b) => b.ms - a.ms);
    const ran = this.runs.filter((r) => r.status !== "skipped");
    const over = process.env.FULL
      ? []
      : ran.filter((r) => r.project === "e2e" && r.status === "passed" && !SLOW.has(r.key) && r.ms > FAST_MS * r.slack);
    const slack = Math.max(1, ...this.runs.map((r) => r.slack));
    const total = ran.reduce((s, r) => s + r.ms, 0);
    const lines = [
      `speed: ${ran.length} tests ran, ${this.runs.length - ran.length} skipped, ${(total / 1000).toFixed(0)} s of test time, load slack up to x${slack.toFixed(2)}`,
      ...slowest.slice(0, 10).map((r) => `  ${(r.ms / 1000).toFixed(1).padStart(6)} s ${r.status === "passed" ? "" : `[${r.status}] `}${r.key}`),
    ];
    for (const r of over) lines.push(`  TOO SLOW FOR THE FAST TIER ${(r.ms / 1000).toFixed(1)} s: ${r.key}`);
    if (over.length) lines.push(`  Make it faster, or add its key to ${SLOW_LIST} so only the full tier runs it.`);
    console.log(lines.join("\n"));
    const dir = resolve(__dirname, "../../test-results");
    mkdirSync(dir, { recursive: true });
    writeFileSync(resolve(dir, "speed.json"), JSON.stringify({ slack, runs: slowest }, null, 1));
    if (over.length && result.status === "passed" && !process.env.CI) return { status: "failed" as const };
  }
}
