import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";

// Fixed sleeps and raised timeouts are where browser tests lose their time. Each file may keep
// what it had when this ratchet went in (tests/support/speed-ratchet.json) and never gain more.
// Wait on the thing itself instead: expect.poll, toHaveAttribute, page.waitForFunction, or
// page.clock to run timers forward.
const ROOT = resolve(__dirname, "../..");
const DIRS = ["tests/e2e", "tests/support", "tests/journeys"];
const COUNTS = { sleeps: /\bwaitForTimeout\(|new Promise\(\s*\(?\s*\w+\s*\)?\s*=>\s*setTimeout\(/g, timeouts: /\btest\.setTimeout\(|\btest\.slow\(/g };
type Kind = keyof typeof COUNTS;

const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : /\.ts$/.test(name) ? [path] : [];
  });

const measure = () => {
  const out: Record<Kind, Record<string, number>> = { sleeps: {}, timeouts: {} };
  for (const dir of DIRS)
    for (const path of files(resolve(ROOT, dir))) {
      const text = readFileSync(path, "utf8");
      for (const kind of Object.keys(COUNTS) as Kind[]) {
        const n = text.match(COUNTS[kind])?.length ?? 0;
        if (n) out[kind][relative(ROOT, path)] = n;
      }
    }
  for (const kind of Object.keys(out) as Kind[]) out[kind] = Object.fromEntries(Object.entries(out[kind]).sort());
  return out;
};

const RATCHET = resolve(ROOT, "tests/support/speed-ratchet.json");

describe("browser test speed ratchet", () => {
  const now = measure();
  let allowed = JSON.parse(readFileSync(RATCHET, "utf8")) as Record<Kind, Record<string, number>>;
  // UPDATE_RATCHET=1 locks in files that dropped sleeps and never raises an allowance.
  // UPDATE_RATCHET=reset takes today's counts as the allowance, for merging branches that both moved.
  if (process.env.UPDATE_RATCHET === "reset") {
    allowed = now;
    writeFileSync(RATCHET, JSON.stringify(now, null, 2) + "\n");
  } else if (process.env.UPDATE_RATCHET) {
    for (const kind of Object.keys(COUNTS) as Kind[])
      allowed[kind] = Object.fromEntries(
        Object.entries(allowed[kind]).flatMap(([file, n]) => (now[kind][file] ? [[file, Math.min(n, now[kind][file])]] : [])),
      );
    writeFileSync(RATCHET, JSON.stringify(allowed, null, 2) + "\n");
  }
  for (const kind of Object.keys(COUNTS) as Kind[])
    it(`adds no ${kind === "sleeps" ? "fixed sleeps" : "raised test timeouts"}`, () => {
      const grew = Object.entries(now[kind])
        .filter(([file, n]) => n > (allowed[kind][file] ?? 0))
        .map(([file, n]) => `${file}: ${n}, allowed ${allowed[kind][file] ?? 0}`);
      expect(grew, "wait on the thing itself, not the clock").toEqual([]);
    });
});
