import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, posix, resolve } from "node:path";
import { gzipSync } from "node:zlib";
import { chromium } from "@playwright/test";

const LOGIN = "AddisonGoolsbee";
const CACHE = join(homedir(), "packages/addisongoolsbee-notes/github-cache");
const OUT = resolve(import.meta.dirname, "../src/worlds/projects/data/projects.json");
const LISTING = join(CACHE, "repos.json");
const SUBJECT_MAX = 72;
const FORK_MIN = 3;
const MEDIA = resolve(import.meta.dirname, "../public/project-media");
const SHOTS = join(CACHE, "shots");
const REMOTE = join(CACHE, "remote");
const UA = "site-projects-fetch";
const SHOT_VERSION = 2;
const FONTS = resolve(import.meta.dirname, "../public/fonts");
const COLORS = Object.fromEntries(
  [...readFileSync(resolve(import.meta.dirname, "../src/worlds/projects/colors.ts"), "utf8").matchAll(/^\s*"?([^":\n]+?)"?:\s*"(#[0-9a-f]{6})"/gim)].map((m) => [m[1], m[2]]),
);
const CODE_SKIP = /(^|\/)(node_modules|dist|build|target|vendor|out|venv|\.venv|__pycache__|obj|bin|Library|Packages|ProjectSettings|migrations|fixtures|tests?|spec|__tests__|examples?|dev|tools|bench(es|mark)?|fuzz|docs?|amplify|lib|libs|third_party|external)\/|(^|\/)(foo|bar|baz|tmp|temp|scratch|untitled)\d*\.|\.vm$|(^|\/)index\.html$|\.min\.|\.d\.ts$|\.(test|spec)\.|(^|\/)(setup|conftest|vite-env|serviceWorker|reportWebVitals|setupTests)\.|config|secret|credential|\.env|(^|\/)\.[\w-]+rc\.(js|cjs|json)$|__init__\.py$/i;
const SENSITIVE = /(api[_-]?key|secret|token|passw(or)?d|auth)\w*["']?\s*[:=]\s*["'`][^"'`\s]{6,}|["'`][A-Za-z0-9+/_=-]{32,}["'`]|BEGIN [A-Z ]*PRIVATE KEY|[\w.+-]+@[\w-]+\.[a-z]{2,}/i;
const DEFINITION = /^\s*(export\s+)?(default\s+)?(async\s+)?(def|class|function|fn|pub(\(crate\))?\s+fn|impl|struct|enum|interface|local\s+function|CHIP|module|func)\b|^\s*(export\s+)?const\s+\w+\s*=\s*(async\s*)?\(|^\s*[A-Za-z_][\w<>:*&,\s]*\s[*&]?\w+\s*\([^;]*\)\s*\{?\s*$|^\s*(function\s+)?[\w-]+\s*\(\)\s*\{?\s*$/;
const SHELL_FILES = /(^|\/)\.(zshrc|bashrc|zprofile|bash_profile|profile)$/;
const ROWS = 20;
const WIDTH = 64;
const JUNK = new Set([".DS_Store", ".gitignore", ".gitattributes", ".vscode/", ".idea/"]);
const THUMB = 480;
const LARGE = 1600;
const MIN_SIDE = 160;
const SITE_SHARE = 0.985;
const SKIP_IMAGE = /shields\.io|badgen\.net|badge|github-readme-stats|komarev|codecov|travis-ci|circleci|\.svg(\?|$)/i;
const PARKED = /domain (is |may be )?for sale|buy this domain|parked (free|domain)|this domain is parked|hugedomains|sedoparking|dan\.com/i;

const AUTHORS = new Set(["Addison Goolsbee", "AddisonGoolsbee", "Goolsbee Addison"]);

const EXCLUDE = {
  pixelpit: "never finished (Addison, 2026-12-12)",
  "second-of-fame": "never finished (Addison, 2026-12-12)",
  "two-second-fame": "the same unfinished idea as second-of-fame, one commit",
  blinkfame: "the same unfinished idea as second-of-fame, an Amplify skeleton",
  "edx-game-development-course": "course exercises, \"X game development\" (Addison, 2026-12-12)",
  "computer-from-scratch": "a Nand2Tetris course walkthrough, \"computer from scratch\" (Addison, 2026-12-12)",
  wiry: "entirely unfinished (Addison, 2026-12-12)",
  "cs487-assignment-1": "a CPSC 487 problem set",
  "2D-matrix-manipulation": "a CPSC 487 problem set",
  "quaternions-and-SE3": "a CPSC 487 problem set",
  "forward-kinematics": "a CPSC 487 problem set, one commit",
  "creative-embedded-systems": "the CPSC 334 class folder; its real projects have their own repos",
  "falling-blocks": "a three commit tutorial game",
  chomp: "two commits, \"None of this works\"",
  beeps: "two commits of random beeps",
  stuff: "a folder of doodles, by its own README",
  "anki-decks": "flash card decks, not a project",
};

const GROUPS = {
  "herdr-mods": { also: ["herdr-app"] },
  rankyale: { also: ["rankyale-backend"] },
  "yale-butteries-frontend": { name: "yale-butteries", description: "The Yale Butteries app: a React Native frontend with an Express and PostgreSQL backend.", also: ["yale-butteries-backend"] },
};
const MEMBERS = new Map(Object.entries(GROUPS).flatMap(([lead, g]) => g.also.map((n) => [n, lead])));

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
  const repos = [];
  for (let page = 1; ; page++) {
    const res = await fetch(`https://api.github.com/users/${LOGIN}/repos?per_page=100&type=owner&page=${page}`, {
      headers: { "User-Agent": UA, Accept: "application/vnd.github+json", ...(process.env.GITHUB_TOKEN ? { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {}) },
    });
    if (!res.ok) throw new Error(`GitHub listing failed: ${res.status} ${await res.text()}`);
    const batch = await res.json();
    repos.push(...batch);
    if (batch.length < 100) break;
  }
  writeFileSync(LISTING, JSON.stringify(repos));
  return repos;
}

function clone(repo) {
  const dir = join(CACHE, `${repo.name}.git`);
  if (!existsSync(dir)) execFileSync("git", ["clone", "--bare", "--filter=blob:none", "--quiet", repo.clone_url, dir], { stdio: "inherit" });
  else git(dir, ["fetch", "--quiet", "--prune", "origin", "+refs/heads/*:refs/heads/*"]);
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

const blob = (dir, path) => execFileSync("git", ["cat-file", "blob", `HEAD:${path}`], { cwd: dir, maxBuffer: 1 << 28 });
const plain = (s) => s.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/[*_`#]+/g, "").replace(/\s+/g, " ").trim();
const named = (alt) => alt && !/^(untitled|image|img[_ -]?\d+|screenshot)\b|\.(png|jpe?g|gif|webp)$/i.test(alt);
const TEMPLATE = /this template provides|starter template|starter application|create react app|bootstrapped with|^mirror of /i;
const BOILERPLATE = /starter application|^mirror of /i;

function readmeName(dir) {
  return git(dir, ["ls-tree", "--name-only", "HEAD"]).split("\n").find((f) => /^readme(\.(md|markdown))?$/i.test(f));
}

function readmeSummary(dir) {
  const name = readmeName(dir);
  if (!name) return "";
  const text = blob(dir, name).toString("utf8").replace(/```[\s\S]*?```/g, "");
  if (TEMPLATE.test(text.slice(0, 400))) return "";
  for (const para of text.split(/\n\s*\n/)) {
    const raw = para.trim();
    if (!raw || /^([#>|<!-]|\*\s|\d+\.|\*this is a mirror)/i.test(raw) || /@|mailto:|`|\b(p?npm|yarn|pip|cargo|brew)\b|\bto run\b/i.test(raw)) continue;
    const prose = plain(raw.replace(/<[^>]+>/g, ""));
    if (/^github\s+-/i.test(prose)) continue;
    const first = prose.match(/^.*?[.!?](?=\s|$)/)?.[0] ?? prose;
    if (first.split(" ").length >= 6 && first.length <= 240) return first;
  }
  return "";
}

function about(description, summary) {
  if (!description || BOILERPLATE.test(description)) return summary;
  if (description.length >= 40 || !summary || summary.toLowerCase().includes(description.toLowerCase())) return description;
  return `${description.replace(/[.!]?$/, ".")} ${summary}`;
}

const sentence = (s) => s[0].toUpperCase() + s.slice(1);

function readmeRefs(dir, repo) {
  const name = readmeName(dir);
  if (!name) return [];
  const lines = blob(dir, name).toString("utf8").split("\n");
  const refs = [];
  let heading = repo.name;
  lines.forEach((line, i) => {
    const h = line.match(/^#{1,6}\s+(.*)/);
    if (h) heading = plain(h[1]);
    const found = [
      ...[...line.matchAll(/!\[([^\]]*)\]\(\s*<?([^)>]+?)>?(?:\s+"[^"]*")?\s*\)/g)].map((m) => ({ alt: m[1], url: m[2] })),
      ...[...line.matchAll(/<img\b[^>]*>/gi)].map((m) => ({
        alt: m[0].match(/\balt\s*=\s*["']([^"']*)/i)?.[1] ?? "",
        url: m[0].match(/\bsrc\s*=\s*["']([^"']+)/i)?.[1] ?? "",
      })),
    ];
    const next = plain(lines.slice(i + 1).find((l) => l.trim()) ?? "");
    const caption = /^fig(ure)?\.?\s*\d*\s*:/i.test(next) ? next.replace(/^fig(ure)?\.?\s*\d*\s*:\s*/i, "") : "";
    for (const { alt, url } of found) {
      if (!url || SKIP_IMAGE.test(url)) continue;
      refs.push({ url: url.trim(), alt: sentence(caption || (named(alt) ? alt.replace(/[_-]+/g, " ").trim() : heading)), base: posix.dirname(name) });
    }
  });
  return refs;
}

function videoRefs(dir) {
  const name = readmeName(dir);
  if (!name) return [];
  const text = blob(dir, name).toString("utf8");
  const ids = new Set([...text.matchAll(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/))([\w-]{11})(?![\w-])/g)].map((m) => m[1]));
  return [...ids].map((id) => ({ id, url: `https://i.ytimg.com/vi/${id}/maxresdefault.jpg` }));
}

async function download(url) {
  const file = join(REMOTE, createHash("sha1").update(url).digest("hex"));
  if (existsSync(file)) return readFileSync(file);
  const res = await fetch(url, { headers: { "User-Agent": UA } });
  const type = res.headers.get("content-type") ?? "";
  if (!res.ok || !type.startsWith("image/")) throw new Error(`${res.status} ${type}`);
  const body = Buffer.from(await res.arrayBuffer());
  writeFileSync(file, body);
  return body;
}

function sourceOf(dir, ref) {
  if (/^https?:\/\//i.test(ref.url)) return download(ref.url);
  const path = posix.normalize(posix.join(ref.base, decodeURIComponent(ref.url.split(/[?#]/)[0]))).replace(/^\/+/, "");
  if (path.startsWith("..")) throw new Error("outside the repo");
  return blob(dir, path);
}

const sitesOf = (repo) => [
  ...new Set([
    ...(/^https?:\/\//.test(repo.homepage ?? "") ? [repo.homepage] : []),
    ...(repo.has_pages ? [`https://${LOGIN.toLowerCase()}.github.io/${repo.name}/`] : []),
  ]),
];

async function land(page, url) {
  const res = await page.goto(url, { waitUntil: "load", timeout: 45_000 });
  if (!res?.ok()) throw new Error(`HTTP ${res?.status()}`);
  const text = await page.evaluate(() => document.body?.innerText ?? "");
  if (PARKED.test(text) || PARKED.test(new URL(page.url()).host)) throw new Error(`parked at ${page.url()}`);
}

async function settle(page, accept) {
  await page.waitForLoadState("networkidle", { timeout: 20_000 }).catch(() => {});
  for (const wait of [3_000, 9_000]) {
    await page.waitForTimeout(wait);
    await page.evaluate(async () => {
      for (let y = 0; y < Math.min(document.body.scrollHeight, 6000); y += innerHeight) {
        scrollTo(0, y);
        await new Promise((r) => setTimeout(r, 250));
      }
      scrollTo(0, 0);
    });
    await page.waitForTimeout(800);
    const shot = await page.screenshot();
    if (await accept(shot)) return shot;
  }
  return null;
}

async function innerLinks(page) {
  const here = new URL(page.url());
  const links = await page.$$eval("a[href]", (as) => as.map((a) => ({ href: a.href.split("#")[0], text: a.innerText.trim() })));
  const seen = new Set([here.href.split("#")[0]]);
  return links.filter((l) => {
    if (!l.text || seen.has(l.href)) return false;
    seen.add(l.href);
    const u = new URL(l.href);
    return u.origin === here.origin && u.pathname.startsWith(here.pathname.replace(/[^/]*$/, ""));
  });
}

async function visit(browser, repo, accept, refresh) {
  const shot = join(SHOTS, `${repo.name}.png`);
  const note = join(SHOTS, `${repo.name}.json`);
  if (!refresh && existsSync(note)) {
    const cached = JSON.parse(readFileSync(note, "utf8"));
    if (cached.v === SHOT_VERSION) return { ...cached, shot: existsSync(shot) ? readFileSync(shot) : null };
  }
  if (existsSync(shot)) unlinkSync(shot);
  const result = { v: SHOT_VERSION, live: false, final: "", page: "", reasons: [], shot: null };
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  try {
    for (const url of sitesOf(repo)) {
      try {
        await land(page, url);
      } catch (e) {
        result.reasons.push(`${url}: ${e.message.split("\n")[0]}`);
        continue;
      }
      if (!result.live) [result.live, result.final] = [true, page.url()];
      result.shot = await settle(page, accept);
      if (result.shot) break;
      for (const link of (await innerLinks(page)).reverse().slice(0, 6)) {
        try {
          await land(page, link.href);
          result.shot = await settle(page, accept);
        } catch (e) {
          result.reasons.push(`${link.href}: ${e.message.split("\n")[0]}`);
        }
        if (result.shot) {
          result.page = link.text;
          break;
        }
      }
      if (result.shot) break;
      result.reasons.push(`${url}: blank after a long wait and every inner page`);
    }
  } finally {
    await page.close();
  }
  if (result.shot) writeFileSync(shot, result.shot);
  const { shot: _, ...saved } = result;
  writeFileSync(note, JSON.stringify(saved));
  return result;
}

const extOf = (path) => path.slice(path.lastIndexOf(".") + 1).toLowerCase();

function excerpt(text) {
  const lines = text.replace(/\r/g, "").replace(/\n+$/, "").split("\n").map((l) => l.replace(/\t/g, "  ").trimEnd());
  if (lines.length <= ROWS) {
    if (lines.filter((l) => l.trim()).length < 5 || lines.some((l) => SENSITIVE.test(l))) return null;
    return { start: 1, rows: lines.map((l) => (l.length > WIDTH ? `${l.slice(0, WIDTH - 1)}…` : l)) };
  }
  const windows = [0, ...lines.map((l, i) => (i > 0 && DEFINITION.test(l) ? i : -1)).filter((i) => i > 0)]
    .map((start) => {
      const rows = lines.slice(start, start + ROWS);
      while (rows.length && !rows[rows.length - 1].trim()) rows.pop();
      const code = rows.filter((l) => l.trim() && !/^\s*(\/\/|#|--|\*|\/\*)/.test(l));
      const shapes = new Set(code.map((l) => l.trim().split(/[\s(.=:]/)[0])).size;
      return { start, rows, code: code.length, score: shapes * 2 + code.length * 0.5 };
    })
    .filter((w) => w.code >= 10 && !w.rows.some((l) => SENSITIVE.test(l)));
  const best = windows.sort((a, b) => b.score - a.score || a.start - b.start)[0];
  if (!best) return null;
  const indent = Math.min(...best.rows.filter((l) => l.trim()).map((l) => l.match(/^ */)[0].length));
  return { start: best.start + 1, rows: best.rows.map((l) => l.slice(indent)).map((l) => (l.length > WIDTH ? `${l.slice(0, WIDTH - 1)}…` : l)) };
}

function codeFacts(dir, repo, mine) {
  const tree = git(dir, ["ls-tree", "-r", "HEAD"])
    .split("\n")
    .filter((l) => l.split(" ")[1] === "blob")
    .map((l) => l.slice(l.indexOf("\t") + 1));
  const touches = new Map();
  for (const c of mine) for (const f of c.files) touches.set(f, (touches.get(f) ?? 0) + 1);
  const vmDirs = new Set(tree.filter((p) => p.endsWith(".vm")).map((p) => posix.dirname(p)));
  const generated = (path) => path.endsWith(".hack") || (path.endsWith(".asm") && vmDirs.has(posix.dirname(path)));
  const languageOf = (path) => {
    if (SHELL_FILES.test(path)) return "Shell";
    if (posix.basename(path).includes(".")) return EXTENSIONS[extOf(path)];
    if (!touches.has(path)) return undefined;
    const bang = blob(dir, path).subarray(0, 80).toString("utf8").match(/^#!.*\b(bash|zsh|sh|python3?|node)\b/)?.[1];
    return bang && { bash: "Shell", zsh: "Shell", sh: "Shell", python: "Python", python3: "Python", node: "JavaScript" }[bang];
  };
  const read = tree
    .map((path) => ({ path, lang: languageOf(path), n: touches.get(path) ?? 0 }))
    .filter((f) => f.lang && f.lang !== "Jupyter Notebook" && f.n > 0 && !CODE_SKIP.test(f.path) && !generated(f.path))
    .sort((a, b) => b.n - a.n)
    .slice(0, 16)
    .map((f) => ({ ...f, text: blob(dir, f.path).toString("utf8") }))
    .filter((f) => !f.text.includes("\0") && f.text.length >= 80 && f.text.length <= 300_000)
    .map((f) => ({ ...f, snippet: excerpt(f.text), score: f.n * (1 + Math.log10(f.text.split("\n").length)) * (f.lang === repo.language ? 1.25 : 1) }))
    .filter((f) => f.snippet)
    .sort((a, b) => b.score - a.score || a.path.split("/").length - b.path.split("/").length);
  if (!read.length) return null;
  const { text, score: _, ...file } = read[0];
  const most = file.n >= 3 && read.every((f) => f.n <= file.n);
  const top = new Map();
  for (const path of tree) {
    const [head, ...rest] = path.split("/");
    const key = rest.length ? `${head}/` : head;
    top.set(key, (top.get(key) ?? 0) + 1);
  }
  const langs = new Map();
  for (const path of tree) {
    const lang = SHELL_FILES.test(path) ? "Shell" : EXTENSIONS[extOf(path)];
    if (lang && !CODE_SKIP.test(path)) langs.set(lang, (langs.get(lang) ?? 0) + 1);
  }
  return {
    ...file,
    most,
    total: text.replace(/\n+$/, "").split("\n").length,
    commits: mine.length,
    files: tree.length,
    top: [...top].filter(([name]) => !JUNK.has(name)).sort((a, b) => Number(b[0].endsWith("/")) - Number(a[0].endsWith("/")) || b[1] - a[1]).slice(0, 9),
    langs: [...langs].sort((a, b) => b[1] - a[1]).slice(0, 4),
  };
}

const escape = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const KEYWORDS = new Set(
  "def class function fn pub impl struct enum interface const let var return if else elif for while in of import from export default async await new this self match use mod local end then do void int bool float double char string public private static func type and or not None null true false True False nil try except catch finally raise throw with as yield lambda CHIP IN OUT PARTS".split(" "),
);

function highlight(line) {
  const comment = line.match(/^(.*?)(\s*(?:\/\/|#(?![!\[])|--\s).*)$/);
  const [code, rest] = comment && !/["'`]/.test(comment[1].slice(-1)) ? [comment[1], comment[2]] : [line, ""];
  const html = code.replace(/("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|`[^`]*`)|\b(\d+(?:\.\d+)?)\b|\b([A-Za-z_]\w*)\b|([^"'`\w]+)/g, (m, str, num, word, other) => {
    if (str) return `<i class="s">${escape(str)}</i>`;
    if (num) return `<i class="n">${num}</i>`;
    if (word) return KEYWORDS.has(word) ? `<i class="k">${word}</i>` : escape(word);
    return escape(other ?? m);
  });
  return html + (rest ? `<i class="c">${escape(rest)}</i>` : "");
}

function posterHtml(repo, facts) {
  const color = COLORS[facts.lang] ?? "#9aa6d6";
  const plural = (n, word) => `${n.toLocaleString("en-US")} ${word}${n === 1 ? "" : "s"}`;
  const total = facts.langs.reduce((n, [, c]) => n + c, 0);
  const rows = facts.snippet.rows.map((l, i) => `<div><b>${facts.snippet.start + i}</b>${highlight(l) || " "}</div>`).join("");
  const top = facts.top.map(([name, n]) => `<li><span>${escape(name)}</span><em>${name.endsWith("/") ? plural(n, "file") : ""}</em></li>`).join("");
  const bar = facts.langs.map(([lang, n]) => `<span style="flex:${n};background:${COLORS[lang] ?? "#9aa6d6"}"></span>`).join("");
  const legend = facts.langs.map(([lang, n]) => `<li><i style="background:${COLORS[lang] ?? "#9aa6d6"}"></i>${escape(lang)} <em>${Math.round((n / total) * 100)}%</em></li>`).join("");
  return `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face{font-family:Fredoka;src:url(/fonts/fredoka-latin-wght-normal.woff2) format("woff2");font-weight:300 700}
@font-face{font-family:Nunito;src:url(/fonts/nunito-latin-wght-normal.woff2) format("woff2");font-weight:200 1000}
*{box-sizing:border-box;margin:0;padding:0}
body{width:1280px;height:800px;background:#0a0e1f;color:#e8edff;font-family:Nunito,sans-serif;display:flex;gap:28px;padding:44px;overflow:hidden}
.code{flex:1;min-width:0;background:#121838;border:1px solid #303f6f;border-radius:28px;padding:26px 30px;display:flex;flex-direction:column}
.bar{display:flex;align-items:center;gap:10px;font-size:19px;color:#b9c2e6;margin-bottom:18px}
.dot{width:14px;height:14px;border-radius:50%;background:${color};box-shadow:0 0 14px ${color}}
pre{font:500 17.5px/1.56 "DejaVu Sans Mono",monospace;color:#e8edff;white-space:pre;overflow:hidden;flex:1}
pre b{display:inline-block;width:52px;color:#4f556e;font-weight:400;text-align:right;margin-right:22px}
i{font-style:normal}.k{color:${color}}.s{color:#a8f0dd}.n{color:#ffcf3f}.c{color:#7d86a8}
aside{width:330px;display:flex;flex-direction:column;gap:22px}
h1{font:600 44px/1.05 Fredoka,sans-serif;word-break:break-word}
.lang{font-size:20px;color:#b9c2e6;margin-top:8px}
h2{font:600 15px Nunito;letter-spacing:.12em;text-transform:uppercase;color:#7d86a8;margin-bottom:10px}
.why{font-size:19px;line-height:1.4;color:#d5dbf5}
ul{list-style:none;font-size:18px;line-height:1.55}
li{display:flex;justify-content:space-between;gap:10px}li span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}li em{font-style:normal;color:#7d86a8}
.langs{display:flex;height:12px;border-radius:6px;overflow:hidden;gap:3px;margin-bottom:12px}
.legend li{justify-content:flex-start;align-items:center}.legend li i{width:11px;height:11px;border-radius:50%;margin-right:9px}.legend li em{margin-left:auto}
</style></head><body>
<section class="code"><div class="bar"><span class="dot"></span>${escape(facts.path)}<span style="margin-left:auto;color:#7d86a8">lines ${facts.snippet.start}–${facts.snippet.start + facts.snippet.rows.length - 1} of ${facts.total}</span></div><pre>${rows}</pre></section>
<aside>
<div><h1>${escape(repo.name)}</h1><div class="lang">${plural(facts.files, "file")} · ${plural(facts.commits, "commit")}</div></div>
<div><h2>${facts.most ? "Most changed file" : "From the code"}</h2><p class="why">${escape(facts.path.split("/").pop())}${facts.most ? ` changed in ${facts.n} of ${facts.commits} commits` : `, ${facts.total} lines of ${escape(facts.lang)}`}</p></div>
<div><h2>In the repo</h2><ul>${top}</ul></div>
<div><h2>Languages</h2><div class="langs">${bar}</div><ul class="legend">${legend}</ul></div>
</aside></body></html>`;
}

const MAGIC = [
  ["image/png", [0x89, 0x50, 0x4e, 0x47]],
  ["image/jpeg", [0xff, 0xd8, 0xff]],
  ["image/gif", [0x47, 0x49, 0x46]],
  ["image/webp", [0x52, 0x49, 0x46, 0x46]],
];
const sniff = (buf) => MAGIC.find(([, bytes]) => bytes.every((b, i) => buf[i] === b))?.[0];

async function createEncoder(browser) {
  const page = await browser.newPage();
  let current = null;
  await page.route("https://media.invalid/**", (route) =>
    route.request().url().endsWith("/src")
      ? route.fulfill({ body: current, contentType: "application/octet-stream" })
      : route.fulfill({ body: "<!doctype html>", contentType: "text/html" }),
  );
  await page.goto("https://media.invalid/");
  return async (buf, maxShare = 0.96) => {
    const type = sniff(buf);
    if (!type) throw new Error("unknown image format");
    current = buf;
    const out = await page.evaluate(
      async ({ type, thumb, large, min, maxShare }) => {
        const data = await (await fetch("/src")).arrayBuffer();
        const decoder = new ImageDecoder({ data, type });
        await decoder.tracks.ready;
        const { image } = await decoder.decode({ frameIndex: Math.floor(decoder.tracks.selectedTrack.frameCount * 0.4) });
        const w = image.displayWidth;
        const h = image.displayHeight;
        if (Math.min(w, h) < min) return { skip: `too small, ${w}x${h}` };
        const probe = new OffscreenCanvas(128, 80).getContext("2d", { willReadFrequently: true });
        probe.drawImage(image, 0, 0, 128, 80);
        const px = probe.getImageData(0, 0, 128, 80).data;
        const counts = new Map();
        for (let i = 0; i < px.length; i += 4) {
          const key = ((px[i] >> 4) << 8) | ((px[i + 1] >> 4) << 4) | (px[i + 2] >> 4);
          counts.set(key, (counts.get(key) ?? 0) + 1);
        }
        const share = Math.max(...counts.values()) / (128 * 80);
        if (share > maxShare) return { skip: `blank, ${Math.round(share * 100)}% one color` };
        const encode = async (box, quality) => {
          const s = Math.min(1, box / Math.max(w, h));
          const canvas = new OffscreenCanvas(Math.round(w * s), Math.round(h * s));
          const g = canvas.getContext("2d");
          g.imageSmoothingQuality = "high";
          g.drawImage(image, 0, 0, canvas.width, canvas.height);
          const bytes = new Uint8Array(await (await canvas.convertToBlob({ type: "image/webp", quality })).arrayBuffer());
          let bin = "";
          for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
          return { w: canvas.width, h: canvas.height, b64: btoa(bin) };
        };
        return { share, thumb: await encode(thumb, 0.8), large: await encode(large, 0.82) };
      },
      { type, thumb: THUMB, large: LARGE, min: MIN_SIDE, maxShare },
    );
    if (out.skip) throw new Error(out.skip);
    return out;
  };
}

async function createPoster(browser) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  let html = "";
  await page.route("https://poster.invalid/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    return path.startsWith("/fonts/")
      ? route.fulfill({ body: readFileSync(join(FONTS, posix.basename(path))), contentType: "font/woff2" })
      : route.fulfill({ body: html, contentType: "text/html; charset=utf-8" });
  });
  return async (repo, facts) => {
    html = posterHtml(repo, facts);
    await page.goto("https://poster.invalid/");
    await page.evaluate(() => document.fonts.ready);
    return page.screenshot();
  };
}

async function collectMedia(listed, out, refresh, histories) {
  for (const dir of [MEDIA, SHOTS, REMOTE]) mkdirSync(dir, { recursive: true });
  const browser = await chromium.launch({
    executablePath: process.env.PLAYWRIGHT_CHROME_PATH,
    args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"],
  });
  const encode = await createEncoder(browser);
  const poster = await createPoster(browser);
  const written = new Set();
  try {
    for (const entry of out) {
      const repo = listed.get(entry.repo ?? entry.name);
      const dir = join(CACHE, `${repo.name}.git`);
      const slug = repo.name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
      const sources = [
        ...readmeRefs(dir, repo).map((ref) => ({ label: ref.url, alt: ref.alt, load: () => sourceOf(dir, ref) })),
        ...videoRefs(dir).map((v) => ({ label: v.url, alt: `A frame from the ${repo.name} video linked in its README`, load: () => download(v.url) })),
      ];
      entry.homepage = "";
      if (sitesOf(repo).length) {
        const accept = (buf) => encode(buf, SITE_SHARE).then(() => true, () => false);
        const { live, reasons, final, page, shot } = await visit(browser, repo, accept, refresh);
        if (live) entry.homepage = final;
        if (shot) sources.push({ label: final, alt: page ? `The ${page} page of the ${repo.name} site` : `The ${repo.name} homepage`, kind: "site", load: () => shot });
        else console.log(`  ${repo.name}: no screenshot: ${reasons.join("; ")}`);
      }
      entry.images = [];
      const add = async (src) => {
        try {
          const { thumb, large, share } = await encode(await src.load(), src.kind === "site" ? SITE_SHARE : 0.96);
          const file = `${slug}-${entry.images.length + 1}`;
          writeFileSync(join(MEDIA, `${file}.webp`), Buffer.from(large.b64, "base64"));
          writeFileSync(join(MEDIA, `${file}-t.webp`), Buffer.from(thumb.b64, "base64"));
          written.add(`${file}.webp`).add(`${file}-t.webp`);
          entry.images.push({ file, w: large.w, h: large.h, alt: src.alt, ...(src.kind ? { kind: src.kind } : {}) });
          console.log(`  ${repo.name}: ${file} ${src.kind ?? "readme"} ${large.w}x${large.h} (${Math.round(share * 100)}% top color) from ${src.label}`);
        } catch (e) {
          console.log(`  ${repo.name}: skipped ${src.label}: ${e.message.split("\n")[0]}`);
        }
      };
      for (const src of sources) await add(src);
      if (!entry.images.length) {
        const facts = codeFacts(dir, repo, histories.get(repo.name));
        if (facts) await add({ label: facts.path, alt: `Lines ${facts.snippet.start} to ${facts.snippet.start + facts.snippet.rows.length - 1} of ${facts.path}${facts.most ? `, the file changed most often in ${repo.name}` : ` in ${repo.name}`}`, kind: "code", load: () => poster(repo, facts) });
        else console.log(`  ${repo.name}: no code file to show`);
      }
      if (!entry.images.length) delete entry.images;
    }
  } finally {
    await browser.close();
  }
  for (const f of readdirSync(MEDIA)) if (!written.has(f)) unlinkSync(join(MEDIA, f));
  const bytes = [...written].reduce((n, f) => n + statSync(join(MEDIA, f)).size, 0);
  console.log(`${out.filter((r) => r.images).length} repos with pictures, ${written.size} files, ${bytes} bytes`);
}

async function main() {
  const refresh = process.argv.includes("--refresh");
  const identities = process.argv.includes("--identities");
  mkdirSync(CACHE, { recursive: true });
  const repos = (await listing()).filter((r) => !r.private);

  if (identities) {
    const seen = new Map();
    for (const repo of repos) {
      for (const c of history(clone(repo))) {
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
  const histories = new Map();
  const byName = new Map(repos.map((r) => [r.name, r]));
  const mineOf = (repo) => history(clone(repo)).filter(isMine).sort((a, b) => a.time - b.time);
  for (const repo of repos) {
    if (EXCLUDE[repo.name] || MEMBERS.has(repo.name)) continue;
    const group = GROUPS[repo.name];
    const parts = [repo, ...(group?.also ?? []).map((n) => byName.get(n))];
    const counted = parts.map((r) => ({ repo: r, mine: mineOf(r) })).filter((p) => p.mine.length >= (p.repo.fork ? FORK_MIN : 1));
    if (!counted.length || counted[0].repo !== repo) continue;
    const mine = counted.flatMap((p, part) => p.mine.map((c) => ({ ...c, part }))).sort((a, b) => a.time - b.time);
    histories.set(repo.name, counted[0].mine);
    const base = mine[0].time;
    let prev = base;
    const description = (group?.description ?? repo.description ?? "").trim();
    out.push({
      name: group?.name ?? repo.name,
      ...(group?.name ? { repo: repo.name } : {}),
      description: about(description, readmeSummary(join(CACHE, `${repo.name}.git`))),
      language: repo.language ?? "",
      homepage: repo.homepage ?? "",
      url: repo.html_url,
      stars: counted.reduce((n, p) => n + p.repo.stargazers_count, 0),
      fork: repo.fork,
      also: counted.slice(1).map((p) => ({ name: p.repo.name, url: p.repo.html_url, fork: p.repo.fork, commits: p.mine.length })),
      created: repo.created_at.slice(0, 10),
      pushed: parts.map((r) => r.pushed_at).sort().pop().slice(0, 10),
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
      ...(counted.length > 1 ? { parts: mine.map((c) => c.part) } : {}),
    });
    if (!out.at(-1).also.length) delete out.at(-1).also;
  }
  out.sort((a, b) => a.base - b.base);
  await collectMedia(new Map(repos.map((r) => [r.name, r])), out, refresh, histories);

  const json = JSON.stringify({ login: LOGIN, generated: new Date().toISOString().slice(0, 10), languages, repos: out });
  mkdirSync(resolve(OUT, ".."), { recursive: true });
  writeFileSync(OUT, json);
  const commits = out.reduce((n, r) => n + r.dt.length, 0);
  console.log(`${out.length} repos, ${commits} commits, ${json.length} bytes, ${gzipSync(json).length} gzipped`);
}

await main();
