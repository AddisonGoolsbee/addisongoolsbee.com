import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { gzipSync } from "node:zlib";

const LOGIN = "AddisonGoolsbee";
const CACHE = join(homedir(), "packages/addisongoolsbee-notes/github-cache");
const OUT = resolve(import.meta.dirname, "../src/worlds/projects/data/projects.json");
const LISTING = join(CACHE, "repos.json");
const SUBJECT_MAX = 72;

const AUTHORS = new Set(["Addison Goolsbee", "AddisonGoolsbee", "Goolsbee Addison"]);

const EXTENSIONS = {
  ts: "TypeScript", tsx: "TypeScript", mts: "TypeScript",
  js: "JavaScript", jsx: "JavaScript", mjs: "JavaScript", cjs: "JavaScript",
  py: "Python", ipynb: "Jupyter Notebook",
  rs: "Rust", c: "C", h: "C", cpp: "C++", cc: "C++", hpp: "C++", ino: "C++",
  cs: "C#", lua: "Lua", sh: "Shell", zsh: "Shell", bash: "Shell",
  html: "HTML", htm: "HTML", css: "CSS", scss: "CSS",
  hack: "Hack", asm: "Hack", hdl: "Hack", tst: "Hack", vm: "Hack", jack: "Hack",
  java: "Java", kt: "Kotlin", swift: "Swift", go: "Go", rb: "Ruby",
};

const git = (dir, args) => execFileSync("git", args, { cwd: dir, encoding: "utf8", maxBuffer: 1 << 28 });

async function listing() {
  if (existsSync(LISTING)) return JSON.parse(readFileSync(LISTING, "utf8"));
  const res = await fetch(`https://api.github.com/users/${LOGIN}/repos?per_page=100&type=owner`, {
    headers: { "User-Agent": "site-projects-fetch", Accept: "application/vnd.github+json" },
  });
  if (!res.ok) throw new Error(`GitHub listing failed: ${res.status} ${await res.text()}`);
  const text = await res.text();
  writeFileSync(LISTING, text);
  return JSON.parse(text);
}

function clone(repo, refresh) {
  const dir = join(CACHE, `${repo.name}.git`);
  if (!existsSync(dir)) {
    execFileSync("git", ["clone", "--bare", "--filter=blob:none", "--quiet", repo.clone_url, dir], { stdio: "inherit" });
  } else if (refresh) {
    git(dir, ["fetch", "--quiet", "--prune", "origin", "+refs/heads/*:refs/heads/*"]);
  }
  return dir;
}

const SEP = "\x1e";

function history(dir) {
  const raw = git(dir, [
    "log", "--all", "--no-renames", "--name-only", "--date-order",
    `--format=${SEP}%H%x1f%an%x1f%ae%x1f%at%x1f%s`,
  ]);
  return raw.split(SEP).slice(1).map((chunk) => {
    const [head, ...rest] = chunk.split("\n");
    const [hash, name, email, time, subject] = head.split("\x1f");
    return { hash, name, email, time: Number(time), subject, files: rest.filter(Boolean) };
  });
}

function dominantLanguage(files) {
  const counts = new Map();
  for (const file of files) {
    const ext = file.slice(file.lastIndexOf(".") + 1).toLowerCase();
    const lang = EXTENSIONS[ext];
    if (lang) counts.set(lang, (counts.get(lang) ?? 0) + 1);
  }
  let best = null;
  let most = 0;
  for (const [lang, n] of counts) if (n > most) [best, most] = [lang, n];
  return best;
}

const truncate = (s) => (s.length > SUBJECT_MAX ? `${s.slice(0, SUBJECT_MAX - 1).trimEnd()}…` : s);
const isMine = (c) => AUTHORS.has(c.name);

async function main() {
  const refresh = process.argv.includes("--refresh");
  const identities = process.argv.includes("--identities");
  mkdirSync(CACHE, { recursive: true });
  const repos = (await listing()).filter((r) => !r.fork && !r.private);

  if (identities) {
    const seen = new Map();
    for (const repo of repos) {
      for (const c of history(clone(repo, refresh))) {
        const key = `${c.name} <${c.email}>`;
        const entry = seen.get(key) ?? { n: 0, repos: new Set() };
        entry.n++;
        entry.repos.add(repo.name);
        seen.set(key, entry);
      }
    }
    for (const [key, { n, repos: r }] of [...seen].sort((a, b) => b[1].n - a[1].n)) {
      console.log(String(n).padStart(6), key, [...r].slice(0, 6).join(","));
    }
    return;
  }

  const languages = [];
  const langIndex = (lang) => {
    if (lang === null) return -1;
    let i = languages.indexOf(lang);
    if (i < 0) i = languages.push(lang) - 1;
    return i;
  };

  const out = [];
  for (const repo of repos) {
    const mine = history(clone(repo, refresh)).filter(isMine).sort((a, b) => a.time - b.time);
    if (!mine.length) continue;
    const base = mine[0].time;
    let prev = base;
    out.push({
      name: repo.name,
      description: repo.description ?? "",
      language: repo.language ?? "",
      homepage: repo.homepage ?? "",
      url: repo.html_url,
      stars: repo.stargazers_count,
      created: repo.created_at.slice(0, 10),
      pushed: repo.pushed_at.slice(0, 10),
      base,
      dt: mine.map((c) => {
        const d = c.time - prev;
        prev = c.time;
        return d;
      }),
      files: mine.map((c) => c.files.length),
      lang: mine.map((c) => langIndex(dominantLanguage(c.files))),
      subjects: mine.map((c) => truncate(c.subject)),
      hashes: mine.map((c) => c.hash.slice(0, 7)),
    });
  }
  out.sort((a, b) => a.base - b.base);

  const json = JSON.stringify({ login: LOGIN, generated: new Date().toISOString().slice(0, 10), languages, repos: out });
  mkdirSync(resolve(OUT, ".."), { recursive: true });
  writeFileSync(OUT, json);
  const commits = out.reduce((n, r) => n + r.dt.length, 0);
  console.log(`${out.length} repos, ${commits} commits, ${json.length} bytes, ${gzipSync(json).length} gzipped`);
}

await main();
