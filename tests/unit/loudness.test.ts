// @vitest-environment jsdom
import { writeFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { capture, level, offlineSite, type Level } from "../support/loudness";
import type { Category, Entry } from "./loudness/kit";

const TARGET: Record<Category, number> = { tick: -40, typing: -34, feedback: -32, impact: -30, event: -26, music: -32, ambience: -36 };
const TOLERANCE = 3;

let all: Entry[] = [];
const measured: (Entry & Level)[] = [];

beforeAll(async () => {
  await offlineSite();
  const groups: Record<string, Entry[]> = {
    site: (await import("./loudness/site")).site,
    samples: (await import("./loudness/samples")).samples,
    arcade: (await import("./loudness/arcade")).arcade,
    worlds: (await import("./loudness/worlds")).worlds,
  };
  const only = process.env.LOUDNESS_ONLY?.split(",");
  all = Object.entries(groups).flatMap(([k, v]) => (!only || only.includes(k) ? v : []));
  for (const e of all) {
    let stop: (() => void) | undefined;
    const fire = () => {
      const r = e.fire();
      stop = typeof r === "function" ? r : undefined;
    };
    const x = await capture(fire, e.seconds ?? 3, () => stop?.());
    if (e.alone) {
      const bed = await capture(() => {
        const r = e.alone!();
        stop = typeof r === "function" ? r : undefined;
      }, e.seconds ?? 3, () => stop?.());
      for (let i = 0; i < x.length; i++) x[i] -= bed[i];
    }
    measured.push({ ...e, ...level(x) });
  }
  if (process.env.LOUDNESS_OUT) {
    const rows = measured.map((m) => `| ${m.id} | ${m.category} | ${m.lufs.toFixed(1)} | ${m.peak.toFixed(1)} | ${(m.lufs - TARGET[m.category]).toFixed(1)} |`);
    writeFileSync(process.env.LOUDNESS_OUT, ["| sound | category | LUFS-M max | peak dBFS | off target dB |", "|---|---|---|---|---|", ...rows].join("\n") + "\n");
  }
}, 900_000);

describe("loudness", () => {
  it("measures every sound", () => {
    expect(measured.length).toBe(all.length);
    for (const m of measured) expect(m.lufs, m.id).toBeGreaterThan(-80);
  });

  it("keeps every sound within 3 dB of its category target", () => {
    const off = measured.filter((m) => Math.abs(m.lufs - TARGET[m.category]) > TOLERANCE).map((m) => `${m.id} ${m.category} ${(m.lufs - TARGET[m.category]).toFixed(1)} dB`);
    expect(off).toEqual([]);
  });
});
