import { readFileSync } from "node:fs";
import { relative, resolve } from "node:path";

// The default run is the fast tier. Tests that took 6 s or more with page time warped are listed in
// slow-e2e.json and run only in the full tier: FULL=1, or name their spec on the command line.
// The speed reporter fails a fast tier test only past FAST_MS, so tests near 6 s don't flap.
export const FAST_MS = 10_000;
const ROOT = resolve(__dirname, "../..");
export const SLOW_LIST = resolve(__dirname, "slow-e2e.json");
export const SLOW = new Set<string>(JSON.parse(readFileSync(SLOW_LIST, "utf8")));
export const keyOf = (project: string, file: string, titles: string[]) => `${project} ${relative(ROOT, file)} › ${titles.join(" › ")}`;

// naming files or a grep on the command line runs them whatever their tier
export const full = () => !!process.env.FULL || process.argv.slice(process.argv.indexOf("test") + 1).some((a) => !a.startsWith("-") || /^-(g|-grep)/.test(a));
