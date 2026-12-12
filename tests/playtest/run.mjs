#!/usr/bin/env node
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, openSync, readFileSync, writeFileSync, createWriteStream } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { CHALLENGES } from "./challenges.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, "").split("=")));
const round = args.round ?? "round";
const base = args.base ?? "http://127.0.0.1:4470";
const runs = Number(args.runs ?? 3);
const width = Number(args.concurrency ?? 3);
const minutes = Number(args.minutes ?? 20);
const models = (args.models ?? "fable,astra").split(",");
const ids = args.challenges ? args.challenges.split(",") : CHALLENGES.map((c) => c.id);
const HOME = process.env.HOME;

const prompt = (c, dir) => `You are playtesting a small 3D platformer through a command line tool. Judge it as a player would: play, do not read the game's source code.

${c.goal.startsWith("piece:") ? `Goal: finish the place "${c.name}" (goal id ${c.goal}). Something near where you start can be finished; work out what and do it. goal shows where it finishes while you can see it.` : `Goal: light the lamp "${c.name}" (goal id ${c.goal}) by touching it.`} You start on the planet ${c.planetName}.

Run commands from ${dir}:
- node ${here}/play.mjs observe  prints the current state as JSON.
- node ${here}/play.mjs act '<steps>'  plays the steps, then prints the state. The game is paused between commands, so take your time.
- node ${here}/play.mjs shot  saves a JPEG of the screen and prints its path. Look at it with your image viewing tool. Use them sparingly, at most 50.

<steps> is a JSON array of {"keys": [...], "ms": n, "turn": degrees, "pitch": degrees}. Keys are held together for ms milliseconds. turn rotates the camera and your heading (positive is right) before the keys; pitch sets the camera's absolute up/down angle. Example: [{"turn": 30}, {"keys": ["KeyW", "ShiftLeft"], "ms": 800}, {"keys": ["KeyW", "Space"], "ms": 300}].

Keys: KeyW KeyA KeyS KeyD move relative to your heading, ShiftLeft runs, Space jumps (hold longer to jump higher), KeyC crouches. Tap Space again in mid air for a spin. KeyC in mid air is a ground pound. KeyC with Space while running is a long jump, standing still it is a high back flip. Space in mid air against a wall kicks off it. Jumping on a flower pad launches you to another planet. Thorns and drifting off into space respawn you at the planet's arrival or the last lantern you touched.

The state uses your own frame: ahead, right and above are metres from your feet along your heading, your right and your up. goal shows where the lamp is while you can see it, and "seen": false when it is hidden behind the planet or something else. On dark planets hazards only show inside your own lamp's small pool of light. A hazard with "active": false is there but harmless right now. looks, when present, says what a creature looks like it is doing. ground shows the drop under you (0m) and 1.5, 3 and 5 m away in four directions (null means no ground, a fall into space) and the distance to a wall. events lists what just happened.

You have ${process.env.PLAYTEST_ACTS ?? 100} act calls. Stop as soon as the output says "done": true, or when you run out. End with one line: SUCCESS or GAVE UP, then where you got stuck or what was hardest.`;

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
  const dir = resolve(here, ".runs", round, `${c.id}-${model}-${n}`);
  mkdirSync(dir, { recursive: true });
  const logFd = openSync(join(dir, "session.log"), "a");
  const session = spawn(process.execPath, [join(here, "session.mjs"), dir, base, c.planet, c.goal], { stdio: ["ignore", logFd, logFd] });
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
  const last = note.trim().split("\n").filter(Boolean).slice(-2).join(" ").slice(0, 240);
  return { ...job, summary, note: last, usage };
}

const jobs = [];
for (const id of ids) {
  const c = CHALLENGES.find((x) => x.id === id);
  if (!c) throw new Error(`no challenge ${id}`);
  for (let n = 1; n <= runs; n++) for (const model of models) jobs.push({ c, model, n });
}

const results = [];
const pending = [...jobs];
const lane = async () => {
  while (pending.length) {
    const job = pending.shift();
    const r = await once(job);
    results.push(r);
    console.log(`${job.c.id} ${job.model} ${job.n}: ${r.error ?? (r.summary.success ? "lit" : "not lit")} acts ${r.summary?.acts} deaths ${r.summary?.deaths}`);
    write();
  }
};

const median = (xs) => {
  if (!xs.length) return "-";
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor((s.length - 1) / 2)];
};

function write() {
  const rows = [...results].sort((a, b) => ids.indexOf(a.c.id) - ids.indexOf(b.c.id) || a.model.localeCompare(b.model) || a.n - b.n);
  const lines = [`# Playtest ${round}`, "", `Base ${base}, ${runs} runs per model per challenge, ${process.env.PLAYTEST_ACTS ?? 100} act calls, ${minutes} min cap.`, "", "## Summary", "", "| challenge | model | lit | median acts to light | median deaths | median sim s |", "|---|---|---|---|---|---|"];
  for (const id of ids)
    for (const model of models) {
      const rs = rows.filter((r) => r.c.id === id && r.model === model && r.summary);
      if (!rs.length) continue;
      const ok = rs.filter((r) => r.summary.success);
      lines.push(`| ${id} | ${model} | ${ok.length}/${rs.length} | ${median(ok.map((r) => r.summary.at))} | ${median(rs.map((r) => r.summary.deaths))} | ${median(ok.map((r) => Math.round(r.summary.t)))} |`);
    }
  lines.push("", "## Runs", "", "| challenge | model | run | lit | acts | deaths | death causes | attempts | shots | closest m | sim s | wall s | model check | where it got stuck |", "|---|---|---|---|---|---|---|---|---|---|---|---|---|---|");
  for (const r of rows) {
    if (r.error) {
      lines.push(`| ${r.c.id} | ${r.model} | ${r.n} | error | | | | | | | | | | ${r.error} |`);
      continue;
    }
    const s = r.summary;
    const causes = Object.entries(s.reasons).map(([k, v]) => `${k} ${v}`).join(", ") || "none";
    lines.push(`| ${r.c.id} | ${r.model} | ${r.n} | ${s.success ? "yes" : "no"} | ${s.acts} | ${s.deaths} | ${causes} | ${s.deaths + 1} | ${s.shots} | ${s.closest ?? "-"} | ${Math.round(s.t)} | ${s.wall} | ${r.usage} | ${r.note.replace(/\|/g, "/").replace(/\n/g, " ")} |`);
  }
  writeFileSync(join(here, "results", `${round}.md`), lines.join("\n") + "\n");
}

await Promise.all(Array.from({ length: Math.min(width, 3) }, lane));
write();
