#!/usr/bin/env node
import { spawn } from "node:child_process";
import { createWriteStream, existsSync, mkdirSync, openSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, "").split("=")));
const round = args.round ?? "round";
const base = args.base ?? "http://127.0.0.1:4752";
const runs = Number(args.runs ?? 2);
const width = Number(args.concurrency ?? 4);
const minutes = Number(args.minutes ?? 15);
const models = (args.models ?? "fable,astra").split(",");
const resultsDir = args.out ?? join(here, "results");
const HOME = process.env.HOME;
const SECTIONS = ["knee", "shelves", "flue", "brow", "glass", "drums", "needles", "moons", "spire"];
const FROM = [-1, 10, 38, 62, 86, 104, 123, 150, 176];
const plan = JSON.parse(readFileSync(join(here, "plan.json"), "utf8"));
const sectionAt = (y) => FROM.reduce((i, f, k) => (y >= f ? k : i), 0);
const challenges = SECTIONS.map((id, i) => {
  const before = plan.lands.filter((l) => sectionAt(l.y) < i);
  const start = i === 0 ? { x: -18, y: 0 } : before[before.length - 1];
  return { id, start: `${start.x.toFixed(2)},${(start.y + 0.02).toFixed(2)}`, goal: i + 1 < FROM.length ? FROM[i + 1] : 202 };
});
const ids = args.challenges ? args.challenges.split(",") : challenges.map((c) => c.id);
const play = resolve(here, "../play.mjs");

const prompt = (c, dir) => `You are playtesting a 2D game through a command line tool. Judge it as a player would: play, do not read the game's source code.

You ride a pogo stick up a tall mountain. Goal: get your foot to a height of ${c.goal} m (you start around ${Number(c.start.split(",")[1]).toFixed(0)} m)${c.goal === 202 ? " and ring the bell at the very top" : ""}. A fall can drop you a long way.

Run commands from ${dir}:
- node ${play} observe  prints the current state as JSON.
- node ${play} act '<steps>'  plays the steps, then prints the state. The game is paused between commands, so take your time.
- node ${play} shot  saves a JPEG of the screen and prints its path. Look at it with your image viewing tool. Use them sparingly, at most 40.

<steps> is a JSON array of {"aim": degrees, "hold": true|false, "ms": n}. aim is where you want the stick to lean, from -100 (far left) to 100 (far right), 0 is upright; the rider turns toward it quickly but not instantly, in the air too. hold is the spring button, held for ms milliseconds. Example: [{"aim": 20, "hold": true, "ms": 400}, {"aim": 20, "hold": false, "ms": 900}].

How the stick works: if the button is not held when the stick touches down, you bounce a small hop along the stick. If it is held when the stick touches down, the stick plants and stays planted while you hold; let go to jump along the stick, harder the longer it was held (it stops growing after about 0.8 s). While planted you can still change the lean. Some surfaces are slippery, some are bouncy. Only the stick's tip grips; hitting things with your body just knocks you around.

The state: foot is your stick tip in metres (x right, y up), height is its height, tilt is the current lean in degrees, state is planted or air, charge is how charged a planted jump is (0 to 1). surfaces lists nearby edges relative to your stick tip: from and to are [right, up] metres, facing says which way the edge faces (up means you can stand on it), kind is the material. goal.above is how far the goal height is above you. wallGripSeconds appears while you are planted on a wall: how long until the grip gives out. events lists what just happened, including falls.

You have ${process.env.PLAYTEST_ACTS ?? 80} act calls. Stop as soon as the output says "done": true, or when you run out. End with one line: SUCCESS or GAVE UP, then where you got stuck or what was hardest, and anything that felt unfair or unpredictable.`;

const agent = (model, c, dir) => {
  const p = prompt(c, dir);
  if (model === "fable") {
    const env = { ...process.env, PLAYTEST_DIR: dir };
    delete env.CLAUDE_CODE_CHILD_SESSION;
    return { cmd: `${HOME}/config/work/claude-stable/claude`, args: ["--settings", `${HOME}/config/work/claude-stable/settings.team.json`, "--model", "claude-fable-5-2", "--dangerously-skip-permissions", "-p", p, "--output-format", "json"], env, out: "agent.json" };
  }
  return { cmd: `${HOME}/.local/bin/ai-codex`, args: ["exec", "--skip-git-repo-check", "-C", dir, "-o", join(dir, "last.txt"), p], env: { ...process.env, PLAYTEST_DIR: dir }, out: "agent.log" };
};

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function once(job) {
  const { c, model, n } = job;
  const dir = join("/tmp/hopspire/runs", round, `${c.id}-${model}-${n}`);
  mkdirSync(dir, { recursive: true });
  const logFd = openSync(join(dir, "session.log"), "a");
  const session = spawn(process.execPath, [join(here, "session.mjs"), dir, base, c.start, String(c.goal)], { stdio: ["ignore", logFd, logFd] });
  for (let i = 0; i < 240 && !existsSync(join(dir, "ready")); i++) await wait(500);
  if (!existsSync(join(dir, "ready"))) {
    session.kill("SIGTERM");
    return { ...job, error: "session never became ready" };
  }
  const a = agent(model, c, dir);
  const out = createWriteStream(join(dir, a.out));
  const child = spawn(a.cmd, a.args, { cwd: dir, env: a.env, stdio: ["ignore", "pipe", "pipe"] });
  child.stdout.pipe(out);
  child.stderr.pipe(createWriteStream(join(dir, "agent.err")));
  const timer = setTimeout(() => child.kill("SIGTERM"), minutes * 60_000);
  await new Promise((r) => child.on("close", r));
  clearTimeout(timer);
  session.kill("SIGTERM");
  await new Promise((r) => session.on("close", r));
  const summary = JSON.parse(readFileSync(join(dir, "summary.json"), "utf8"));
  let note = "";
  let usage = "";
  if (model === "fable") {
    try {
      const j = JSON.parse(readFileSync(join(dir, "agent.json"), "utf8"));
      note = j.result ?? "";
      usage = Object.keys(j.modelUsage ?? {}).join(" ");
    } catch {
      note = "(no json result)";
    }
  } else {
    note = existsSync(join(dir, "last.txt")) ? readFileSync(join(dir, "last.txt"), "utf8") : "(no last message)";
    usage = "astra";
  }
  const last = note.trim().split("\n").filter(Boolean).slice(-3).join(" ").slice(0, 400);
  return { ...job, summary, note: last, usage };
}

const jobs = [];
for (let n = 1; n <= runs; n++)
  for (const id of ids) {
    const c = challenges.find((x) => x.id === id);
    if (!c) throw new Error(`no challenge ${id}`);
    for (const model of models) jobs.push({ c, model, n });
  }

const results = [];
const pending = [...jobs];
const median = (xs) => {
  if (!xs.length) return "-";
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor((s.length - 1) / 2)];
};

function write() {
  const rows = [...results].sort((a, b) => ids.indexOf(a.c.id) - ids.indexOf(b.c.id) || a.model.localeCompare(b.model) || a.n - b.n);
  const lines = [`# Hopspire model playtest ${round}`, "", `Base ${base}, ${runs} runs per model per section, ${process.env.PLAYTEST_ACTS ?? 80} act calls, ${minutes} min cap. Each run starts where the previous section ends.`, "", "## Per section", "", "| section | model | cleared | median acts to clear | falls (all runs) | metres fallen | median best height gained m |", "|---|---|---|---|---|---|---|"];
  for (const id of ids)
    for (const model of models) {
      const rs = rows.filter((r) => r.c.id === id && r.model === model && r.summary);
      if (!rs.length) continue;
      const ok = rs.filter((r) => r.summary.success);
      const start = Number(rs[0].c.start.split(",")[1]);
      lines.push(`| ${id} | ${model} | ${ok.length}/${rs.length} | ${median(ok.map((r) => r.summary.at))} | ${rs.reduce((a, r) => a + r.summary.falls, 0)} | ${rs.reduce((a, r) => a + r.summary.drops.reduce((x, y) => x + y, 0), 0)} | ${median(rs.map((r) => Math.round((r.summary.best - start) * 10) / 10))} |`);
    }
  lines.push("", "## Runs", "", "| section | model | run | cleared | acts | falls | drops m | best m | shots | wall s | model check | notes |", "|---|---|---|---|---|---|---|---|---|---|---|---|");
  for (const r of rows) {
    if (r.error) {
      lines.push(`| ${r.c.id} | ${r.model} | ${r.n} | error | | | | | | | | ${r.error} |`);
      continue;
    }
    const s = r.summary;
    lines.push(`| ${r.c.id} | ${r.model} | ${r.n} | ${s.success ? "yes" : "no"} | ${s.acts} | ${s.falls} | ${s.drops.join(" ") || "-"} | ${s.best.toFixed(1)} | ${s.shots} | ${s.wall} | ${r.usage} | ${r.note.replace(/\|/g, "/").replace(/\n/g, " ")} |`);
  }
  mkdirSync(resultsDir, { recursive: true });
  writeFileSync(join(resultsDir, `${round}.md`), lines.join("\n") + "\n");
}

const lane = async () => {
  while (pending.length) {
    const job = pending.shift();
    const r = await once(job);
    results.push(r);
    console.log(`${job.c.id} ${job.model} ${job.n}: ${r.error ?? (r.summary.success ? "cleared" : "not cleared")} acts ${r.summary?.acts} falls ${r.summary?.falls}`);
    write();
  }
};

await Promise.all(Array.from({ length: width }, lane));
write();
