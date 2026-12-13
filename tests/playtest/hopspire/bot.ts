import { readFileSync, writeFileSync } from "node:fs";
import { BELL, SECTIONS, SPARKS, sectionAt } from "../../../src/worlds/arcade/games/hopspire/mountain";
import { jump, search, settle, start, surface, terrain, type Jump, type Landing, type Run } from "./search";
import { seeded } from "./noisy";
import { noisyClimb, type ClimbResult } from "./noisy";
import { createRig, type Rig } from "../../../src/worlds/arcade/games/hopspire/rig";

const [cmd, ...rest] = process.argv.slice(2);
const opt = Object.fromEntries(rest.map((a) => a.replace(/^--/, "").split("=")));

type Plan = { jumps: Jump[]; lands: { x: number; y: number }[]; runs?: Run };

function svg(traces: { pts: [number, number][]; color: string }[], marks: { x: number; y: number; color: string }[] = []) {
  const s = 6;
  const minX = -62;
  const maxX = 62;
  const minY = -10;
  const maxY = 214;
  const W = (maxX - minX) * s;
  const H = (maxY - minY) * s;
  const X = (x: number) => ((x - minX) * s).toFixed(1);
  const Y = (y: number) => ((maxY - y) * s).toFixed(1);
  const fill: Record<string, string> = { rock: "#303f6f", ice: "#6fe9ff", drum: "#ff4d6d" };
  const out = [`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><rect width="100%" height="100%" fill="#05070f"/>`];
  for (let y = 0; y <= 210; y += 10) out.push(`<line x1="0" x2="${W}" y1="${Y(y)}" y2="${Y(y)}" stroke="#1a2138" stroke-width="1"/><text x="4" y="${Number(Y(y)) - 3}" fill="#4f556e" font-size="12">${y}</text>`);
  for (const sec of SECTIONS) out.push(`<line x1="0" x2="${W}" y1="${Y(sec.from)}" y2="${Y(sec.from)}" stroke="#5e33a8" stroke-width="1.5"/><text x="${W - 90}" y="${Number(Y(sec.from)) - 4}" fill="#a26bff" font-size="14">${sec.id}</text>`);
  for (const sh of terrain.shapes) out.push(`<polygon points="${sh.points.map(([x, y]) => `${X(x)},${Y(y)}`).join(" ")}" fill="${fill[sh.mat]}" stroke="#a8f0dd" stroke-width="0.8"/>`);
  out.push(`<circle cx="${X(BELL[0])}" cy="${Y(BELL[1])}" r="${1.6 * s}" fill="#ffcf3f"/>`);
  for (const t of traces) out.push(`<polyline points="${t.pts.map(([x, y]) => `${X(x)},${Y(y)}`).join(" ")}" fill="none" stroke="${t.color}" stroke-width="1.6" opacity="0.85"/>`);
  for (const m of marks) out.push(`<circle cx="${X(m.x)}" cy="${Y(m.y)}" r="3" fill="${m.color}"/>`);
  out.push("</svg>");
  return out.join("\n");
}

function replay(plan: Plan, from: number[] | null) {
  let r: Rig = from ? settle(createRig(from[0], from[1])) : start();
  const pts: [number, number][] = [[r.x, r.y]];
  const marks: { x: number; y: number; color: string }[] = [];
  for (const j of plan.jumps) {
    const land = jump(r, j, pts);
    r = land.rig;
    marks.push({ x: r.fx, y: r.fy, color: "#ffcf3f" });
    if (land.bell) break;
  }
  return { pts, marks, rig: r };
}

if (cmd === "map") {
  const traces: { pts: [number, number][]; color: string }[] = [];
  let marks: { x: number; y: number; color: string }[] = [];
  if (opt.plan) {
    const r = replay(JSON.parse(readFileSync(opt.plan, "utf8")), opt.from ? opt.from.split(",").map(Number) : null);
    traces.push({ pts: r.pts, color: "#7fe283" });
    marks = r.marks;
  }
  writeFileSync(opt.out ?? "/tmp/hopspire/map.svg", svg(traces, marks));
}

if (cmd === "record") {
  const plan: Plan = JSON.parse(readFileSync(opt.plan, "utf8"));
  const runs: Run = [];
  let r = start(runs);
  for (const j of plan.jumps) r = jump(r, j, undefined, runs).rig;
  plan.runs = runs;
  writeFileSync(opt.out ?? opt.plan, JSON.stringify(plan));
  console.log(JSON.stringify({ runs: runs.length, steps: runs.reduce((a, b) => a + b[2], 0) }));
}

if (cmd === "climb") {
  const limit = Number(opt.limit ?? 4000);
  const t0 = Date.now();
  const from = opt.from ? opt.from.split(",").map(Number) : null;
  const found = search(from ? settle(createRig(from[0], from[1])) : start(), limit, undefined, true, from ? from[1] - 14 : -Infinity, Number(opt.sturdy ?? 1));
  const plan: Plan = { jumps: found.path.map((p) => p.jump), lands: found.path.map((p) => ({ x: p.to.fx, y: p.to.fy })) };
  if (!from) {
    const runs: Run = [];
    let r = start(runs);
    for (const j of plan.jumps) r = jump(r, j, undefined, runs).rig;
    plan.runs = runs;
  }
  writeFileSync(opt.out ?? "/tmp/hopspire/plan.json", JSON.stringify(plan));
  const bySection = new Map<number, number>();
  for (const l of plan.lands) bySection.set(sectionAt(l.y), (bySection.get(sectionAt(l.y)) ?? 0) + 1);
  console.log(JSON.stringify({ bell: found.bell, best: found.best, expanded: found.expanded, jumps: plan.jumps.length, secs: (Date.now() - t0) / 1000, perSection: [...bySection].map(([i, n]) => `${SECTIONS[i].id}:${n}`) }));
}

if (cmd === "noisy") {
  const plan: Plan = JSON.parse(readFileSync(opt.plan, "utf8"));
  const runs = Number(opt.runs ?? 10);
  const levels = [
    { name: "steady", aim: (1.5 * Math.PI) / 180, hold: 0.02 },
    { name: "shaky", aim: (3 * Math.PI) / 180, hold: 0.04 },
  ].filter((l) => !opt.level || l.name === opt.level);
  const lines: string[] = [];
  for (const level of levels) {
    const results: ClimbResult[] = [];
    const t0 = Date.now();
    for (let i = 0; i < runs; i++) {
      const res = noisyClimb(plan, level, 1000 + i, Number(opt.max ?? 2500));
      results.push(res);
      console.error(`${level.name} ${i}: bell ${res.bell} jumps ${res.jumps} peak ${res.peak.toFixed(0)} stuck ${JSON.stringify(res.stuck)} ${(Date.now() - t0) / 1000}s`);
    }
    const done = results.filter((r) => r.bell);
    lines.push(`### ${level.name} (aim error ${((level.aim * 180) / Math.PI).toFixed(1)} deg, hold error ${level.hold * 1000} ms, ${runs} climbs)`, "");
    lines.push(`Reached the bell ${done.length}/${runs}. Median jumps ${done.length ? done.map((r) => r.jumps).sort((a, b) => a - b)[Math.floor(done.length / 2)] : "-"}. Stuck spots: ${results.flatMap((r) => r.stuck.map((s) => `${s.x},${s.y}`)).join(" ") || "none"}.`, "");
    lines.push("| section | entries per climb | jumps per climb | falls per climb | metres fallen per climb | longest fall m | common drops m |", "|---|---|---|---|---|---|---|");
    SECTIONS.forEach((sec, i) => {
      const avg = (f: (r: ClimbResult) => number) => (results.reduce((a, r) => a + f(r), 0) / results.length).toFixed(1);
      const drops = results.flatMap((r) => r.sections[i].drops);
      const counts = new Map<number, number>();
      for (const d of drops) counts.set(Math.round(d / 5) * 5, (counts.get(Math.round(d / 5) * 5) ?? 0) + 1);
      const common = [...counts].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([d, n]) => `${d} (${n}x)`).join(", ");
      lines.push(`| ${sec.id} | ${avg((r) => r.sections[i].entries)} | ${avg((r) => r.sections[i].jumps)} | ${avg((r) => r.sections[i].falls)} | ${avg((r) => r.sections[i].metres)} | ${Math.max(0, ...results.map((r) => r.sections[i].longest)).toFixed(0)} | ${common || "-"} |`);
    });
    lines.push("");
  }
  writeFileSync(opt.out ?? "/tmp/hopspire/noisy.md", lines.join("\n"));
  console.log(lines.join("\n"));
}

if (cmd === "sparks") {
  const plan: Plan = JSON.parse(readFileSync(opt.plan, "utf8"));
  for (const [i, [sx, sy]] of SPARKS.entries()) {
    const starts = plan.lands.filter((l) => l.y < sy + 1).sort((a, b) => Math.hypot(a.x - sx, a.y - sy) - Math.hypot(b.x - sx, b.y - sy)).slice(0, 3);
    let best: { jumps: number; from: string; drop: number } | null = null;
    for (const l of starts) {
      const from = settle(createRig(l.x, l.y + 0.02));
      const found = search(from, Number(opt.limit ?? 40), (n) => n.mode === "planted" && Math.hypot(n.fx - sx, n.fy - (sy - 0.7)) < 1.3, false, l.y - 30);
      if (found.path.length && Math.hypot(found.path[found.path.length - 1].to.fx - sx, found.path[found.path.length - 1].to.fy - (sy - 0.7)) < 1.3) {
        best = { jumps: found.path.length, from: `${l.x.toFixed(1)},${l.y.toFixed(1)}`, drop: 0 };
        break;
      }
    }
    const below = terrain.ground(sx, sy - 1.2, 300);
    console.log(JSON.stringify({ spark: i, at: [sx, sy], reachable: !!best, ...best, missLandsAt: Number.isFinite(below) ? Math.round(below) : null, missDrop: Number.isFinite(below) ? Math.round(sy - below) : null }));
  }
}

const gauss = (rand: () => number) => Math.sqrt(-2 * Math.log(Math.max(1e-9, rand()))) * Math.cos(2 * Math.PI * rand());
const target = (l: Landing) => (l.bell ? "bell" : `${surface(l.rig)}`);

if (cmd === "odds") {
  const plan: Plan = JSON.parse(readFileSync(opt.plan, "utf8"));
  const samples = Number(opt.samples ?? 200);
  const levels = [
    { name: "steady", aim: (1.5 * Math.PI) / 180, hold: 0.02 },
    { name: "shaky", aim: (3 * Math.PI) / 180, hold: 0.04 },
  ];
  const rand = seeded(7);
  let r = start();
  const per = SECTIONS.map(() => levels.map(() => ({ jumps: 0, p: [] as number[], drops: [] as number[] })));
  const worst: string[] = [];
  for (const j of plan.jumps) {
    const exact = jump(r, j);
    const goal = target(exact);
    const sec = sectionAt(r.fy);
    levels.forEach((lv, li) => {
      let ok = 0;
      for (let k = 0; k < samples; k++) {
        const nj = { aim: j.aim + gauss(rand) * lv.aim, hold: Math.max(0.01, j.hold + gauss(rand) * lv.hold), air: j.air + gauss(rand) * lv.aim };
        const l = jump(r, nj);
        if (l.ok && (l.bell || target(l) === goal || l.rig.fy >= exact.rig.fy - 0.5)) ok++;
        else {
          const end = l.ok ? l.rig : settle(l.rig);
          const drop = r.fy - end.fy;
          if (drop > 4) per[sec][li].drops.push(drop);
        }
      }
      per[sec][li].jumps++;
      per[sec][li].p.push(ok / samples);
      if (li === 0 && ok / samples < 0.6) worst.push(`${SECTIONS[sec].id} from ${r.fx.toFixed(1)},${r.fy.toFixed(1)}: ${Math.round((ok / samples) * 100)}%`);
    });
    r = exact.rig;
    if (exact.bell) break;
  }
  const lines = ["| section | jumps | steady: chance to clear first try | steady: expected tries per jump | shaky: chance to clear first try | shaky: expected tries per jump | misses that fall > 4 m (steady) | median fall on a miss m (steady) | longest fall on a miss m |", "|---|---|---|---|---|---|---|---|---|"];
  SECTIONS.forEach((sec, i) => {
    const cells = levels.map((_, li) => {
      const p = per[i][li].p;
      const all = p.reduce((a, b) => a * b, 1);
      const tries = p.reduce((a, b) => a + 1 / Math.max(b, 0.005), 0) / Math.max(1, p.length);
      return [`${Math.round(all * 100)}%`, tries.toFixed(2)];
    });
    const d = per[i][0].drops.sort((a, b) => a - b);
    const misses = per[i][0].p.reduce((a, b) => a + (1 - b) * samples, 0);
    lines.push(`| ${sec.id} | ${per[i][0].jumps} | ${cells[0][0]} | ${cells[0][1]} | ${cells[1][0]} | ${cells[1][1]} | ${misses ? Math.round((d.length / misses) * 100) : 0}% | ${d.length ? Math.round(d[Math.floor(d.length / 2)]) : "-"} | ${d.length ? Math.round(Math.max(...per[i][1].drops, d[d.length - 1])) : "-"} |`);
  });
  lines.push("", "Hardest jumps (steady, under 60%):", ...worst.map((w) => `- ${w}`));
  writeFileSync(opt.out ?? "/tmp/hopspire/odds.md", lines.join("\n") + "\n");
  console.log(lines.join("\n"));
}
