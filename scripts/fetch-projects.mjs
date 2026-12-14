import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { homedir, tmpdir } from "node:os";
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
const BROWSER_UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
const SHOT_VERSION = 3;
const FONTS = resolve(import.meta.dirname, "../public/fonts");
const THUMB = 480;
const LARGE = 1600;
const TILES = [[512, 320, 45_000], [1024, 640, 140_000]];
const PORT = 4772;
const PUBLIC = resolve(import.meta.dirname, "../public");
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
  "herdr-mods": { also: ["herdr-app", "herdr-core"] },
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

const SITES = {
  thebutton: "https://theglobalcounter.com/",
  "dump-truck-news": "https://www.dumptrucknews.com/",
  moonlet: "https://moonlet.spotflop.dev/",
};

const sitesOf = (repo) => [
  ...new Set([
    ...(/^https?:\/\//.test(repo.homepage ?? "") ? [repo.homepage] : []),
    ...(repo.has_pages ? [`https://${LOGIN.toLowerCase()}.github.io/${repo.name}/`] : []),
    ...(SITES[repo.name] ? [SITES[repo.name]] : []),
  ]),
];

async function land(page, url) {
  const res = await page.goto(url, { waitUntil: "load", timeout: 45_000 });
  if (!res?.ok()) throw new Error(`HTTP ${res?.status()}`);
  const text = await page.evaluate(() => document.body?.innerText ?? "");
  if (PARKED.test(text) || PARKED.test(new URL(page.url()).host)) throw new Error(`parked at ${page.url()}`);
}

function homepageOf(repo) {
  for (const url of sitesOf(repo)) {
    let got;
    try {
      got = execFileSync("curl", ["-sSL", "--max-time", "30", "-A", BROWSER_UA, "-w", "\n%{http_code} %{url_effective}", url], { encoding: "utf8", maxBuffer: 1 << 26 });
    } catch (e) {
      console.log(`  ${repo.name}: ${url} is not live: ${e.stderr?.trim() || e.message}`);
      continue;
    }
    const [status, landed] = got.slice(got.lastIndexOf("\n") + 1).split(" ");
    const text = got.slice(0, got.lastIndexOf("\n"));
    if (status.startsWith("2") && !PARKED.test(text) && !PARKED.test(new URL(landed).host)) return landed;
    console.log(`  ${repo.name}: ${url} is not live: ${status.startsWith("2") ? "parked" : `HTTP ${status}`}`);
  }
  return "";
}

const NPM = join(CACHE, "tools/npm-10.9.2/package/bin/npm-cli.js");

function built(name, at) {
  const dir = join(CACHE, "builds", `${name}-${git(join(CACHE, `${name}.git`), ["rev-parse", "--short", at]).trim()}`);
  if (existsSync(join(dir, "dist/index.html"))) return join(dir, "dist");
  if (!existsSync(NPM)) {
    mkdirSync(resolve(NPM, "../../.."), { recursive: true });
    execFileSync("sh", ["-c", `curl -sSL https://registry.npmjs.org/npm/-/npm-10.9.2.tgz | tar -xz -C '${resolve(NPM, "../../..")}'`], { stdio: "inherit" });
  }
  mkdirSync(dir, { recursive: true });
  execFileSync("sh", ["-c", `git --git-dir='${join(CACHE, `${name}.git`)}' archive ${at} | tar -x -C '${dir}'`], { stdio: "inherit" });
  execFileSync(process.execPath, [NPM, "ci", "--no-audit", "--no-fund", "--loglevel=error"], { cwd: dir, stdio: "inherit" });
  execFileSync(process.execPath, ["node_modules/vite/bin/vite.js", "build"], { cwd: dir, stdio: "inherit" });
  return join(dir, "dist");
}

const SETUPS = {
  async camera(page, phase) {
    if (phase !== "before") return;
    await page.addInitScript(() => {
      navigator.mediaDevices.getUserMedia = async () => {
        const canvas = Object.assign(document.createElement("canvas"), { width: 640, height: 480 });
        const g = canvas.getContext("2d");
        setInterval(() => {
          g.fillStyle = "#1b1b1b";
          g.fillRect(0, 0, 640, 480);
        }, 100);
        return canvas.captureStream(10);
      };
    });
  },
  async rankyale(page, phase) {
    if (phase === "before") {
      await page.clock.install({ time: new Date("2025-04-09T13:00:00-04:00") });
      const names = ["Maya Lindqvist", "Theo Okafor", "Priya Raman", "Jonah Whitfield", "Sofia Marchetti", "Eli Nakamura", "Grace Adeyemi", "Owen Castellanos", "Hannah Brooks", "Leo Vasquez", "Ava Kowalski", "Sam Oduya"];
      const entries = names.map((name, i) => ({ id: `s${i}`, name, score: 1400 - i * 23 + (i % 3) * 5, class_year: 2026, image: "assets/defaultStudent.avif" }));
      const years = ["All", "Freshmen", "Sophomores", "Juniors", "Seniors"];
      const answers = {
        getUser: { classYear: 2026, todaysVotes: Object.fromEntries(years.map((y) => [y, 0])), banned: false },
        fetchTopEntries: Object.fromEntries(years.map((y) => [y, entries])),
        fetchRandomBuckets: Object.fromEntries(years.map((y) => [y, [{ a: "s3", b: "s6" }, { a: "s1", b: "s8" }]])),
        getEntriesFromPairs: Object.fromEntries(entries.map((e) => [e.id, e])),
      };
      const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "POST" };
      await page.route(/cloudfunctions\.net\/(\w+)/, (route) =>
        route.request().method() === "OPTIONS"
          ? route.fulfill({ status: 204, headers: cors })
          : route.fulfill({ status: 200, contentType: "application/json", headers: cors, body: JSON.stringify({ result: answers[route.request().url().match(/cloudfunctions\.net\/(\w+)/)[1]] }) }),
      );
      await page.route(/identitytoolkit\.googleapis\.com|securetoken\.googleapis\.com/, (route) =>
        route.fulfill({ status: 200, contentType: "application/json", headers: cors, body: JSON.stringify({ users: [{ localId: "demo", email: "demo@yale.edu", emailVerified: true, providerUserInfo: [] }] }) }),
      );
      return;
    }
    const apiKey = blob(join(CACHE, "rankyale.git"), "src/utils/firebase.ts").toString("utf8").match(/apiKey:\s*"([^"]+)"/)[1];
    const part = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
    const now = Math.floor(Date.now() / 1000);
    const token = `${part({ alg: "none", typ: "JWT" })}.${part({ iat: now, exp: now + 36_000, auth_time: now, user_id: "demo", sub: "demo", email: "demo@yale.edu", firebase: { sign_in_provider: "google.com" } })}.x`;
    const user = { uid: "demo", email: "demo@yale.edu", emailVerified: true, isAnonymous: false, providerData: [], stsTokenManager: { refreshToken: "r", accessToken: token, expirationTime: Date.now() + 36e6 }, createdAt: "1", lastLoginAt: "1", apiKey, appName: "[DEFAULT]" };
    await page.evaluate(
      ({ key, value }) =>
        new Promise((done, fail) => {
          const req = indexedDB.open("firebaseLocalStorageDb", 1);
          req.onupgradeneeded = () => req.result.createObjectStore("firebaseLocalStorage", { keyPath: "fbase_key" });
          req.onerror = fail;
          req.onsuccess = () => {
            const tx = req.result.transaction("firebaseLocalStorage", "readwrite");
            tx.objectStore("firebaseLocalStorage").put({ fbase_key: key, value });
            tx.oncomplete = done;
            tx.onerror = fail;
          };
        }),
      { key: `firebase:authUser:${apiKey}:[DEFAULT]`, value: user },
    );
    await page.reload({ waitUntil: "load" });
  },
};

const FULL_CHROME = join(homedir(), "packages/playtest-browsers");
let fullChrome = null;
const full = () =>
  (fullChrome ??= chromium.launch({ executablePath: join(FULL_CHROME, "chrome-linux64/chrome"), env: { ...process.env, LD_PRELOAD: join(FULL_CHROME, "libstub.so") }, args: ["--no-sandbox", "--disable-blink-features=AutomationControlled"] }));

async function shoot(browser, spec, refresh) {
  const key = (o) => join(SHOTS, `${createHash("sha1").update(JSON.stringify([SHOT_VERSION, o])).digest("hex").slice(0, 20)}.png`);
  const file = key({ ...spec, kind: undefined });
  if (!refresh && existsSync(file)) return readFileSync(file);
  const dist = spec.build && built(spec.build.repo, spec.build.at);
  const server = dist && (await serve(dist, PORT + 1));
  const page = await (spec.full ? await full() : browser).newPage({ viewport: spec.viewport ?? { width: 1280, height: 800 }, ...(spec.full ? { userAgent: BROWSER_UA } : {}) });
  try {
    if (spec.setup) await SETUPS[spec.setup](page, "before");
    await land(page, spec.local ? `http://localhost:${PORT}${spec.local}` : dist ? `http://localhost:${PORT + 1}/` : spec.url);
    if (spec.setup) await SETUPS[spec.setup](page, "after");
    await page.waitForLoadState("networkidle", { timeout: 20_000 }).catch(() => {});
    await page.waitForTimeout(spec.wait ?? 3_000);
    if (spec.css) await page.addStyleTag({ content: spec.css });
    for (const step of spec.steps ?? []) {
      if (step.click) await page.click(step.click, { timeout: 20_000 });
      if (step.at) await page.mouse.click(...step.at);
      if (step.reply) await page.keyboard.type(step.reply(await page.evaluate(() => document.querySelector(".xterm-rows").innerText)), { delay: 60 });
      if (step.type) await page.keyboard.type(step.type, { delay: 60 });
      if (step.press) await page.keyboard.press(step.press);
      if (step.scroll !== undefined) await page.evaluate((y) => scrollTo(0, y), step.scroll);
      if (step.eval) await page.evaluate(step.eval);
      if (step.until) await page.waitForFunction(step.until, null, { timeout: 90_000 });
      await page.waitForTimeout(step.wait ?? 1_500);
    }
    const shot = await page.screenshot(spec.clip ? { clip: spec.clip } : {});
    writeFileSync(file, shot);
    return shot;
  } finally {
    await page.close();
    server?.close();
  }
}

const MIME = { html: "text/html; charset=utf-8", js: "text/javascript", mjs: "text/javascript", css: "text/css", json: "application/json", py: "text/plain", wasm: "application/wasm", png: "image/png", webp: "image/webp", svg: "image/svg+xml", woff2: "font/woff2", gif: "image/gif", jpg: "image/jpeg", jpeg: "image/jpeg", ico: "image/x-icon", avif: "image/avif" };

function serve(root, port) {
  const server = createServer((req, res) => {
    const path = join(root, decodeURIComponent(new URL(req.url, "http://x").pathname));
    const file = existsSync(path) && statSync(path).isFile() ? path : join(root, "index.html");
    if (!path.startsWith(root) || !existsSync(file)) {
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200, { "Content-Type": MIME[extOf(file)] ?? "application/octet-stream" }).end(readFileSync(file));
  });
  return new Promise((done, fail) => server.once("error", fail).listen(port, "127.0.0.1", () => done(server)));
}

const extOf = (path) => path.slice(path.lastIndexOf(".") + 1).toLowerCase();

const escape = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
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
  return async (buf, { maxShare = 0.96, frame = 0.4, focus = null } = {}) => {
    const type = sniff(buf);
    if (!type) throw new Error("unknown image format");
    current = buf;
    const out = await page.evaluate(
      async ({ type, thumb, large, min, maxShare, frame, focus, tiles }) => {
        const data = await (await fetch("/src")).arrayBuffer();
        const decoder = new ImageDecoder({ data, type });
        await decoder.tracks.ready;
        const { image } = await decoder.decode({ frameIndex: Math.floor(decoder.tracks.selectedTrack.frameCount * frame) });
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
        const b64 = (bytes) => {
          let bin = "";
          for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
          return btoa(bin);
        };
        const encode = async (box, quality) => {
          const s = Math.min(1, box / Math.max(w, h));
          const canvas = new OffscreenCanvas(Math.round(w * s), Math.round(h * s));
          const g = canvas.getContext("2d");
          g.imageSmoothingQuality = "high";
          g.drawImage(image, 0, 0, canvas.width, canvas.height);
          const bytes = new Uint8Array(await (await canvas.convertToBlob({ type: "image/webp", quality })).arrayBuffer());
          return { w: canvas.width, h: canvas.height, b64: b64(bytes) };
        };
        const tile = async ([tw, th, budget]) => {
          const [fx, fy, zoom = 1] = focus;
          const fit = Math.min(w, h * (tw / th)) / zoom;
          const [cw, ch] = [fit, fit * (th / tw)];
          const cx = Math.min(Math.max(fx * w - cw / 2, 0), w - cw);
          const cy = Math.min(Math.max(fy * h - ch / 2, 0), h - ch);
          const canvas = new OffscreenCanvas(tw, th);
          const g = canvas.getContext("2d");
          g.imageSmoothingQuality = "high";
          g.drawImage(image, cx, cy, cw, ch, 0, 0, tw, th);
          for (const quality of [0.82, 0.76, 0.7, 0.64, 0.58, 0.52, 0.46, 0.4]) {
            const bytes = new Uint8Array(await (await canvas.convertToBlob({ type: "image/webp", quality })).arrayBuffer());
            if (bytes.length <= budget || quality === 0.4) return { w: tw, h: th, b64: b64(bytes), quality };
          }
        };
        return {
          share,
          thumb: await encode(thumb, 0.8),
          large: await encode(large, 0.82),
          ...(focus ? { tiles: await Promise.all(tiles.map(tile)) } : {}),
        };
      },
      { type, thumb: THUMB, large: LARGE, min: MIN_SIDE, maxShare, frame, focus, tiles: TILES },
    );
    if (out.skip) throw new Error(out.skip);
    return out;
  };
}

const MESHES = { 10202: "cube", 10206: "cylinder", 10207: "sphere", 10208: "capsule", 10209: "plane", 10210: "quad" };
const BUILTIN = "0000000000000000f000000000000000";

function unityDocs(text, prefix = "") {
  const docs = new Map();
  for (const m of text.matchAll(/^--- !u!(\d+) &(-?\d+)( stripped)?\n([\s\S]*?)(?=^--- |(?![\s\S]))/gm)) {
    docs.set(prefix + m[2], { cls: Number(m[1]), id: prefix + m[2], stripped: Boolean(m[3]), body: m[4], over: {} });
  }
  return docs;
}

const raw = (doc, name) => doc.over[name] ?? doc.body.match(new RegExp(`^  ${name.replace(/[.[\]]/g, "\\$&")}: (.*)$`, "m"))?.[1];
const num = (s) => Number(s ?? 0);
const inline = (s) => Object.fromEntries([...(s ?? "").matchAll(/(\w+): ([^,}]+)/g)].map(([, k, v]) => [k, v.trim()]));
const vec = (doc, name, keys) => {
  const base = inline(raw(doc, name));
  return keys.map((k) => num(doc.over[`${name}.${k}`] ?? base[k]));
};
const ref = (doc, name) => inline(raw(doc, name));

function unityScene({ dir, repo }, scenePath) {
  const tree = git(dir, ["ls-tree", "-r", "--name-only", "HEAD"]).split("\n").filter(Boolean);
  const guids = new Map();
  for (const meta of tree.filter((p) => /\.(prefab|mat|png|jpe?g)\.meta$/i.test(p))) {
    const text = blob(dir, meta).toString("utf8");
    guids.set(text.match(/^guid: (\w+)/m)[1], { path: meta.slice(0, -5), meta: text });
  }
  const docs = unityDocs(blob(dir, scenePath).toString("utf8"));
  const alias = new Map();
  for (const doc of [...docs.values()]) {
    if (doc.cls !== 1001) continue;
    const prefab = guids.get(ref(doc, "m_SourcePrefab").guid);
    const prefix = `${doc.id}:`;
    const inner = unityDocs(blob(dir, prefab.path).toString("utf8"), prefix);
    for (const m of doc.body.matchAll(/- target: \{fileID: (-?\d+)[^}]*\}\n\s+propertyPath: (.+)\n\s+value: (.*)\n\s+objectReference: (\{.*\})/g)) {
      const target = inner.get(prefix + m[1]);
      if (target) target.over[m[2]] = m[2].includes("Array.data") ? m[4] : m[3];
    }
    const parent = ref({ body: doc.body.replace(/^ {4}/gm, "  "), over: {} }, "m_TransformParent").fileID;
    for (const d of inner.values()) {
      if ((d.cls === 4 || d.cls === 224) && ref(d, "m_Father").fileID === "0") d.parent = parent;
      docs.set(d.id, d);
    }
  }
  for (const d of docs.values()) if (d.stripped) alias.set(d.id, `${ref(d, "m_PrefabInstance").fileID}:${ref(d, "m_CorrespondingSourceObject").fileID}`);
  const get = (id) => docs.get(alias.get(id) ?? id);
  const local = (id) => (id.includes(":") ? id.slice(0, id.indexOf(":") + 1) : "");
  const within = (doc, field) => {
    const id = ref(doc, field).fileID;
    return id === "0" ? null : get(alias.has(id) ? id : local(doc.id) + id) ?? get(id);
  };
  const transformOf = new Map();
  for (const d of docs.values()) if ((d.cls === 4 || d.cls === 224) && !d.stripped) transformOf.set(within(d, "m_GameObject")?.id, d);
  const active = (go) => go && raw(go, "m_IsActive") !== "0";
  const chain = (t) => {
    const out = [];
    for (let cur = t; cur; ) {
      out.push(cur);
      cur = cur.parent ? get(cur.parent) : within(cur, "m_Father");
    }
    return out;
  };
  const visible = (t) => chain(t).every((x) => active(within(x, "m_GameObject")));
  const trs = (t) => chain(t).map((x) => ({ p: vec(x, "m_LocalPosition", ["x", "y", "z"]), q: vec(x, "m_LocalRotation", ["x", "y", "z", "w"]), s: vec(x, "m_LocalScale", ["x", "y", "z"]) }));
  const colorOf = (doc, name) => vec(doc, name, ["r", "g", "b", "a"]);
  const matColor = (r) => {
    if (!r.guid || r.guid === BUILTIN) return [0.85, 0.85, 0.85, 1];
    const mat = guids.get(r.guid);
    const c = mat && blob(dir, mat.path).toString("utf8").match(/- _Color: \{r: ([\d.e-]+), g: ([\d.e-]+), b: ([\d.e-]+), a: ([\d.e-]+)\}/);
    return c ? c.slice(1).map(Number) : [0.85, 0.85, 0.85, 1];
  };
  const objects = [];
  let camera = null;
  let light = null;
  for (const d of docs.values()) {
    if (d.stripped) continue;
    const go = within(d, "m_GameObject");
    const t = transformOf.get(go?.id);
    if (!t || !visible(t) || raw(d, "m_Enabled") === "0") continue;
    if (d.cls === 33) {
      const mesh = MESHES[ref(d, "m_Mesh").fileID];
      const renderer = [...docs.values()].find((r) => r.cls === 23 && within(r, "m_GameObject") === go);
      if (!mesh || !renderer || raw(renderer, "m_Enabled") === "0") continue;
      const mat = renderer.over["m_Materials.Array.data[0]"] ?? renderer.body.match(/m_Materials:\n\s+- (\{.*\})/)?.[1];
      objects.push({ mesh, color: matColor(inline(mat)), trs: trs(t) });
    }
    if (d.cls === 212) {
      const sprite = ref(d, "m_Sprite");
      const tex = guids.get(sprite.guid);
      objects.push({
        sprite: tex ? `/repo/${repo.name}/HEAD/${tex.path}` : null,
        ppu: num(tex?.meta.match(/spritePixelsToUnits: ([\d.]+)/)?.[1] ?? 100),
        size: num(raw(d, "m_DrawMode")) ? vec(d, "m_Size", ["x", "y"]) : null,
        color: colorOf(d, "m_Color"),
        order: num(raw(d, "m_SortingOrder")),
        trs: trs(t),
      });
    }
    if (d.cls === 20 && !camera) {
      camera = { ortho: raw(d, "orthographic") === "1", size: num(raw(d, "orthographic size")), fov: num(raw(d, "field of view")), near: num(raw(d, "near clip plane")), far: num(raw(d, "far clip plane")), clear: num(raw(d, "m_ClearFlags")), bg: colorOf(d, "m_BackGroundColor"), trs: trs(t) };
    }
    if (d.cls === 108 && !light) light = { color: colorOf(d, "m_Color"), intensity: num(raw(d, "m_Intensity") ?? 1), trs: trs(t) };
  }
  if (!camera) throw new Error(`${repo.name}: no camera in ${scenePath}`);
  return { objects, camera, light };
}

const THREE_JS = resolve(import.meta.dirname, "../node_modules/three/build/three.module.js");

const unityHtml = (ctx, scenePath, { width = 1280, height = 800, fit = false } = {}) => `<!doctype html><body style="margin:0;overflow:hidden"><script type="module">
import * as THREE from "/three/three.module.js";
const scene = ${JSON.stringify(unityScene(ctx, scenePath))};
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setSize(${width}, ${height});
renderer.outputColorSpace = THREE.SRGBColorSpace;
document.body.append(renderer.domElement);
const world = (trs) => {
  const m = new THREE.Matrix4();
  for (const { p, q, s } of [...trs].reverse()) {
    m.multiply(new THREE.Matrix4().compose(new THREE.Vector3(p[0], p[1], -p[2]), new THREE.Quaternion(-q[0], -q[1], q[2], q[3]), new THREE.Vector3(...s)));
  }
  return m;
};
const color = (c) => new THREE.Color().setRGB(c[0], c[1], c[2], THREE.SRGBColorSpace);
const root = new THREE.Scene();
const cam = scene.camera;
root.background = cam.clear === 1 ? new THREE.Color(0x6f8fb5) : color(cam.bg);
const geometry = { cube: new THREE.BoxGeometry(1, 1, 1), sphere: new THREE.SphereGeometry(0.5, 32, 16), cylinder: new THREE.CylinderGeometry(0.5, 0.5, 2, 32), capsule: new THREE.CapsuleGeometry(0.5, 1, 8, 16), plane: new THREE.PlaneGeometry(10, 10).rotateX(-Math.PI / 2), quad: new THREE.PlaneGeometry(1, 1) };
const loader = new THREE.TextureLoader();
const tasks = scene.objects.map(async (o) => {
  let mesh;
  if (o.mesh) {
    mesh = new THREE.Mesh(geometry[o.mesh], new THREE.MeshStandardMaterial({ color: color(o.color), roughness: 0.85 }));
  } else {
    const tex = o.sprite ? await loader.loadAsync(o.sprite) : null;
    if (tex) tex.colorSpace = THREE.SRGBColorSpace;
    const [w, h] = o.size ?? (tex ? [tex.image.width / o.ppu, tex.image.height / o.ppu] : [1, 1]);
    mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, color: color(o.color), transparent: true, opacity: o.color[3], depthTest: false }));
  }
  mesh.matrixAutoUpdate = false;
  mesh.matrix.copy(world(o.trs));
  if (o.sprite !== undefined) mesh.renderOrder = o.order * 1e4 + new THREE.Vector3().setFromMatrixPosition(mesh.matrix).z * 100;
  mesh.visible = o.color[3] > 0;
  root.add(mesh);
});
await Promise.all(tasks);
root.add(new THREE.HemisphereLight(0xdfe8ff, 0x50483f, 1.4));
if (scene.light) {
  const sun = new THREE.DirectionalLight(color(scene.light.color), scene.light.intensity * 2.2);
  const m = world(scene.light.trs);
  sun.position.setFromMatrixPosition(m).add(new THREE.Vector3(0, 0, 1).applyMatrix4(new THREE.Matrix4().extractRotation(m)).multiplyScalar(50));
  sun.target.position.setFromMatrixPosition(m);
  root.add(sun, sun.target);
}
const aspect = ${width} / ${height};
const camera = cam.ortho ? new THREE.OrthographicCamera(-cam.size * aspect, cam.size * aspect, cam.size, -cam.size, cam.near, cam.far) : new THREE.PerspectiveCamera(cam.fov, aspect, cam.near, cam.far);
camera.matrixAutoUpdate = false;
camera.matrix.copy(world(cam.trs.map((x, i) => (i ? x : { ...x, s: [1, 1, 1] }))));
camera.matrixWorld.copy(camera.matrix);
camera.matrixWorldInverse.copy(camera.matrix).invert();
if (${fit}) {
  root.updateMatrixWorld();
  const box = new THREE.Box3();
  root.traverse((m) => m.isMesh && m.visible && box.expandByObject(m));
  const [c, size] = [box.getCenter(new THREE.Vector3()), box.getSize(new THREE.Vector3())];
  const half = Math.max(size.y / 2, size.x / 2 / aspect) * 1.04;
  Object.assign(camera, { left: -half * aspect, right: half * aspect, top: half, bottom: -half });
  camera.updateProjectionMatrix();
  camera.matrix.setPosition(c.x, c.y, camera.matrix.elements[14]);
  camera.matrixWorld.copy(camera.matrix);
  camera.matrixWorldInverse.copy(camera.matrix).invert();
}
renderer.render(root, camera);
document.body.dataset.done = "1";
</script>`;

const DRAWN_CSS = `@font-face{font-family:Fredoka;src:url(/fonts/fredoka-latin-wght-normal.woff2) format("woff2");font-weight:300 700}
@font-face{font-family:Nunito;src:url(/fonts/nunito-latin-wght-normal.woff2) format("woff2");font-weight:200 1000}
*{box-sizing:border-box;margin:0;padding:0}html,body{width:1280px;height:800px;overflow:hidden}
body{font-family:Nunito,sans-serif;color:#1a2138}
.mono{font-family:"DejaVu Sans Mono",monospace}`;
const drawing = (css, body) => `<!doctype html><html><head><meta charset="utf-8"><style>${EMOJI_CSS}${DRAWN_CSS}${css}</style></head><body>${body}</body></html>`;
const hue = (color, text, bold) => `<span style="color:${color}${bold ? ";font-weight:700" : ""}">${escape(text)}</span>`;
const CURSOR = `<i style="display:inline-block;width:.6em;height:1.15em;background:#e8edff;vertical-align:-.22em"></i>`;

function terminalHtml({ bg, title, rows, size = 22 }) {
  return drawing(
    `body{background:${bg};display:flex;align-items:center;justify-content:center}
.win{width:1136px;max-height:696px;background:#0a0e1f;border:6px solid #1a2138;border-radius:28px;overflow:hidden;display:flex;flex-direction:column}
.top{height:52px;flex:none;background:#1a2138;display:flex;align-items:center;padding:0 22px;gap:11px;position:relative}
.top i{width:17px;height:17px;border-radius:50%}
.top span{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font:700 20px Nunito;color:#b9c2e6}
pre{padding:28px 34px 34px;font:500 ${size}px/1.5 "DejaVu Sans Mono","Noto Color Emoji",monospace;color:#e8edff;white-space:pre-wrap;word-break:break-all;tab-size:8}`,
    `<div class="win"><div class="top"><i style="background:#ff5f57"></i><i style="background:#febc2e"></i><i style="background:#28c840"></i><span>${escape(title)}</span></div><pre>${rows.join("\n")}</pre></div>`,
  );
}

function ago(s) {
  const plural = (n, unit) => `${n} ${unit}${n === 1 ? "" : "s"}`;
  if (s < 90) return `${plural(s, "second")} ago`;
  const minutes = Math.round(s / 60);
  if (minutes < 90) return `${plural(minutes, "minute")} ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 36) return `${plural(hours, "hour")} ago`;
  const days = Math.round(hours / 24);
  if (days < 14) return `${plural(days, "day")} ago`;
  if (days < 70) return `${plural(Math.round(days / 7), "week")} ago`;
  if (days < 365) return `${plural(Math.round(days / 30), "month")} ago`;
  const months = Math.floor((days * 24 + 365) / 730);
  return months % 12 ? `${plural(Math.floor(months / 12), "year")}, ${plural(months % 12, "month")} ago` : `${plural(months / 12, "year")} ago`;
}

function dotfilesHtml({ dir }) {
  const rc = blob(dir, ".zshrc").toString("utf8");
  const alias = (name) => rc.match(new RegExp(`^\\s*alias ${name}=(["'])(.*?)\\1`, "m"))[2];
  const log = git(dir, ["log", "-6", "--format=%h%x1f%ad%x1f%ct%x1f%an%x1f%s", "--date=short"]).trim().split("\n").map((l) => l.split("\x1f"));
  const now = Number(log[0][2]) + 7200;
  const prompt = `${hue("#2aa7d6", "dotfiles", true)} ${hue("#3d9bff", "(main)")} ❯ `;
  return terminalHtml({
    bg: "#115e59",
    title: "zsh",
    size: 20,
    rows: [
      `${prompt}grep -c '^alias' .zshrc`,
      String(rc.match(/^\s*alias /gm).length),
      `${prompt}poop`,
      escape(alias("poop").replace(/^echo /, "")),
      `${prompt}type gcan`,
      escape(`gcan is an alias for ${alias("gcan")}`),
      `${prompt}glo -6`,
      ...log.map(([h, d, t, a, s]) => `${hue("#ffcf3f", h)}  ${d} (${hue("#7fe283", ago(now - Number(t)))})\t ${hue("#6fe9ff", `${a}:`)} ${escape(s)}`),
      prompt + CURSOR,
    ],
  });
}

function gnomeHtml({ dir }) {
  const plist = blob(dir, "com.gnomeTemplate.plist").toString("utf8");
  const label = plist.match(/<key>Label<\/key>\s*<string>([^<]+)/)[1];
  const program = plist.match(/<string>(\/usr\/bin\/[^<]+)<\/string>/)[1];
  const interval = plist.match(/<key>StartInterval<\/key>\s*<integer>(\d+)/)[1];
  const sound = blob(dir, "run").toString("utf8").match(/SOUND_LOCATION="\$\{HOME\}([^"]+)"/)[1];
  const prompt = "friend@MacBook-Air ~ % ";
  return terminalHtml({
    bg: "#8f55e8",
    title: "friend — zsh — 80×24",
    size: 21,
    rows: [
      prompt + escape(blob(dir, "README.md").toString("utf8").match(/`(git clone [^`]+)`/)[1]),
      "Cloning into 'gnome-torture'...",
      `${prompt}launchctl list | grep gnome`,
      `-\t0\t${escape(label)}`,
      `${prompt}plutil -p ~/Library/LaunchAgents/${escape(label)}`,
      "{",
      `  "Disabled" => false`,
      `  "Label" => "${escape(label)}"`,
      `  "ProgramArguments" => [`,
      `    0 => "${escape(program)}"`,
      `    1 => "/Users/friend${escape(sound)}"`,
      "  ]",
      `  "RunAtLoad" => true`,
      `  "StartInterval" => ${interval}`,
      "}",
      prompt + CURSOR,
    ],
  });
}

function mirrorHtml() {
  const mirror = join(CACHE, "dump-truck-news.git");
  const upstream = blob(mirror, "README.md").toString("utf8").match(/See upstream: (\S+?)\*/)[1];
  const name = "dump-truck-news";
  const dirPath = `/Users/addison/gh-mirrors`;
  const info = (s) => `${hue("#6b9cff", "[INFO]")} ${escape(s)}`;
  const ok = (s) => `${hue("#7fe283", "[SUCCESS]")} ${escape(s)}`;
  return terminalHtml({
    bg: "#1d9a8f",
    title: "zsh",
    size: 16.5,
    rows: [
      `${hue("#2aa7d6", "~", true)} ❯ gh-mirror-create ${escape(upstream)} ${name}`,
      escape(upstream),
      info("Starting mirror process..."),
      info(`Source: ${upstream}`),
      info(`Target: ${name}`),
      info(`Mirror directory: ${dirPath}`),
      info(`Creating GitHub repository: ${name}`),
      ok("GitHub repository created successfully"),
      info(`Setting up mirror for: ${upstream}`),
      info("Cloning repository..."),
      `Cloning into bare repository '${dirPath}/${name}'...`,
      info("Setting new origin remote..."),
      info("Configuring push settings..."),
      info("Adding mirror notice to README files..."),
      info("Creating temporary working directory for file operations..."),
      info("Added mirror notice to README.md"),
      info("Committed mirror notice changes"),
      info("Cleaning up problematic references..."),
      info("Pushing to your GitHub repository..."),
      `To https://github.com/${LOGIN}/${name}.git`,
      ` * [new branch]      main -> main`,
      ok("Mirror pushed to your GitHub repository!"),
      info(`Your mirror: https://github.com/${LOGIN}/${name}`),
      ok("Mirror setup completed successfully!"),
    ],
  });
}

const KEYCAPS = { cmd: "⌘", shift: "⇧", ctrl: "⌃", alt: "⌥", fn: "fn", hyper: "Hyper", left: "←", right: "→", up: "↑", down: "↓", enter: "⏎", space: "Space", escape: "esc", tab: "⇥", delete: "⌫" };

function mouthpieceHtml({ dir }) {
  const heard = ["Chord pain too.", "Chord command shipped right.", "Run the tests, chord command see.", "Cord hyperspace", "Chord split down.", "Ship it. New line."];
  const tmp = mkdtempSync(join(tmpdir(), "phrase-"));
  let parsed;
  try {
    execFileSync("sh", ["-c", `git --git-dir='${dir}' archive HEAD bin | tar -x -C '${tmp}'`]);
    parsed = heard.map((p) => [p, execFileSync("perl", [join(tmp, "bin/phrase")], { input: p }).toString("utf8").split("\0").filter(Boolean)]);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
  const key = (k) => `<b class="key">${escape(KEYCAPS[k] ?? k.toUpperCase())}</b>`;
  const piece = (p) => {
    const [tag, rest] = [p[0], p.slice(1)];
    if (tag === "t") return `<span class="chip">types <em class="mono">${escape(rest.trim() ? rest : JSON.stringify(rest))}</em></span>`;
    if (tag === "n") return key("enter");
    if (tag === "k") return rest.split("-").map(key).join("");
    if (tag === "f") return `<span class="chip">focus pane <b>${escape(rest)}</b></span>`;
    if (tag === "p") return `<span class="chip">${escape(rest === "split" ? "split pane right" : rest === "split:down" ? "split pane down" : `pane ${rest}`)}</span>`;
    if (tag === "a") return `<span class="chip">go to <b>${escape(rest)}</b></span>`;
    return `<span class="chip">${escape(p)}</span>`;
  };
  const rows = parsed.map(([p, out]) => `<div class="row"><div class="said">“${escape(p)}”</div><div class="arrow">→</div><div class="out">${out.map(piece).join("")}</div></div>`).join("");
  return drawing(
    `body{background:#f3f2ee;padding:54px 70px}
h2{display:grid;grid-template-columns:520px 70px 1fr;font:600 25px Fredoka;color:#4f556e;margin-bottom:18px}
.row{display:grid;grid-template-columns:520px 70px 1fr;align-items:center;height:104px}
.said{justify-self:start;background:#fffdf6;border:5px solid #1a2138;border-radius:26px 26px 26px 6px;padding:12px 24px;font:700 27px Nunito;white-space:nowrap}
.arrow{font:600 40px Fredoka;text-align:center}
.out{display:flex;gap:10px;align-items:center;flex-wrap:wrap}
.key{display:inline-flex;align-items:center;justify-content:center;min-width:58px;height:58px;padding:0 14px;background:#ffcf3f;border:5px solid #1a2138;border-bottom-width:9px;border-radius:14px;font:600 27px Nunito}
.chip{display:inline-flex;align-items:center;gap:10px;height:58px;padding:0 20px;background:#2fc6b3;border:5px solid #1a2138;border-radius:29px;font:700 24px Nunito}
.chip em{font-style:normal;font-size:21px;font-weight:500}`,
    `<h2><span>What the model heard</span><span></span><span>What bin/phrase makes of it</span></h2>${rows}`,
  );
}

function knockHtml({ dir }) {
  const ino = blob(dir, "knock-lock.ino").toString("utf8");
  const code = ino.match(/secretCode\[maxKnocks\] = \{([^}]+)\}/)[1].split(",").map(Number).filter((n) => n > 0);
  const leds = Number(ino.match(/Adafruit_NeoPixel\((\d+),/)[1]);
  const reject = Number(ino.match(/rejectValue = (\d+)/)[1]);
  const words = ["Shave", "and", "a", "hair", "cut,", "two", "bits."];
  const at = code.reduce((a, n) => [...a, a.at(-1) + n], [0]);
  const span = at.at(-1);
  const x = (t) => 40 + (t / span) * 560;
  const ring = Array.from({ length: leds }, (_, i) => {
    const a = (i / leds) * 2 * Math.PI - Math.PI / 2;
    return `<circle cx="${200 + Math.cos(a) * 150}" cy="${200 + Math.sin(a) * 150}" r="27" fill="#7fe283" stroke="#1a2138" stroke-width="6"/>`;
  }).join("");
  const knocks = at.map((t, i) => `<circle cx="${x(t)}" cy="120" r="${i === at.length - 1 || i === 0 ? 30 : 24}" fill="#ffcf3f" stroke="#1a2138" stroke-width="6"/><text x="${x(t)}" y="205" class="w">${escape(words[i])}</text>`).join("");
  const gaps = code.map((n, i) => `<text x="${(x(at[i]) + x(at[i + 1])) / 2}" y="60" class="g">${n}</text>`).join("");
  const state = (color, label) => `<span><i style="background:${color}"></i>${label}</span>`;
  return drawing(
    `body{background:#fff5dc;display:flex;align-items:center;gap:56px;padding:0 70px}
.ring{position:relative;width:400px;height:400px;flex:none}
.ring b{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font:600 34px Fredoka}
.states{display:flex;gap:22px;margin-top:26px;justify-content:center;font:700 21px Nunito}.states i{display:inline-block;width:20px;height:20px;border-radius:50%;border:4px solid #1a2138;margin-right:8px;vertical-align:-3px}
h1{font:600 44px/1.1 Fredoka;margin-bottom:8px}
svg text{font-family:Nunito;text-anchor:middle}.w{font-size:27px;font-weight:800;fill:#1a2138}.g{font-size:21px;font-weight:700;fill:#4f556e}
.code{margin-top:22px;font-size:21px;background:#1a2138;color:#e8edff;border-radius:16px;padding:16px 22px;display:inline-block}
.code em{font-style:normal;color:#ffcf3f}
p{font:600 21px/1.4 Nunito;color:#4f556e;margin-top:18px;max-width:640px}`,
    `<div><div class="ring"><svg width="400" height="400">${ring}</svg><b>unlocked</b></div><div class="states">${state("#ff4d6d", "locked")}${state("#6b9cff", "recording")}${state("#7fe283", "open")}</div></div>
<div><h1>The secret knock</h1><svg width="640" height="230"><line x1="${x(0)}" y1="120" x2="${x(span)}" y2="120" stroke="#1a2138" stroke-width="6" stroke-linecap="round"/>${gaps}${knocks}</svg>
<div class="code mono">int secretCode[] = {<em>${code.join(", ")}</em>};</div>
<p>A piezo hears the knocks. Their gaps are scaled to the longest one, and any gap off by more than ${reject} points keeps the servo shut.</p></div>`,
  );
}

function hsv(h, s = 255, v = 255) {
  const [H, S, V] = [((h % 256) / 256) * 6, s / 255, v / 255];
  const i = Math.floor(H);
  const f = H - i;
  const [p, q, t] = [V * (1 - S), V * (1 - S * f), V * (1 - S * (1 - f))];
  const [r, g, b] = [[V, t, p], [q, V, p], [p, V, t], [p, q, V], [t, p, V], [V, p, q]][i % 6];
  return `rgb(${Math.round(r * 255)},${Math.round(g * 255)},${Math.round(b * 255)})`;
}

function ringlightHtml({ dir }) {
  const count = (n) => Number(blob(dir, `attempt${n}/attempt${n}.ino`).toString("utf8").match(/#define NUM_LEDS\s+(\d+)/)[1]);
  const frame = 85;
  const attempts = [
    [1, (i) => `rgb(${20 + i * 10},${Math.abs(170 - i * 8)},${Math.abs(110 - i * 2)})`],
    [2, (i, n) => hsv(Math.floor((i * 255) / n) % 255)],
    [3, (i) => hsv(i % 2 ? 127 : 0)],
    [4, (i, n) => (i === frame % (n + 1) ? hsv(Math.floor(((n - i) * 255) / n)) : hsv(frame % 255))],
    [5, () => "#fffdf6"],
  ].map(([n, color]) => ({ n, leds: count(n), color }));
  const ring = ({ leds, color }, size, radius, dot) =>
    `<svg width="${size}" height="${size}">${Array.from({ length: leds }, (_, i) => {
      const a = (i / leds) * 2 * Math.PI - Math.PI / 2;
      return `<circle cx="${size / 2 + Math.cos(a) * radius}" cy="${size / 2 + Math.sin(a) * radius}" r="${dot}" fill="${color(i, leds)}" stroke="#303f6f" stroke-width="${dot > 8 ? 4 : 1.5}"/>`;
    }).join("")}</svg>`;
  const [last, ...early] = [attempts[4], ...attempts.slice(0, 4)];
  return drawing(
    `body{background:#0a0e1f;color:#e8edff;display:flex;align-items:center;padding:0 56px;gap:40px}
.big{position:relative;width:640px;height:640px;flex:none}
.big div{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center}
.big b{font:600 46px Fredoka}.big span{font:600 22px/1.4 Nunito;color:#b9c2e6;margin-top:8px}
.grid{display:grid;grid-template-columns:repeat(2,240px);gap:26px 34px}
.grid div{text-align:center;font:700 20px Nunito;color:#b9c2e6}.grid b{display:block;font:600 24px Fredoka;color:#e8edff}`,
    `<div class="big">${ring(last, 640, 300, 5.2)}<div><b>attempt${last.n}</b><span>${last.leds} WS2812 LEDs<br>all CRGB(255, 255, 255)</span></div></div>
<div class="grid">${early.map((a) => `<div>${ring(a, 240, 92, a.leds > 20 ? 11 : 15)}<b>attempt${a.n}</b>${a.leds} LEDs</div>`).join("")}</div>`,
  );
}

function lazyHtml({ dir }) {
  const readme = blob(dir, "README.md").toString("utf8");
  const per = Number(readme.match(/about (\d+) MB per session/)[1]);
  const sessions = Number(readme.match(/(\d+) sessions is around/)[1]);
  const [lo, hi] = readme.match(/costs (\d+) to (\d+) MB/).slice(1).map(Number);
  const full = per * sessions;
  const bar = (mb, color) => `<i style="width:${Math.max(10, (mb / full) * 760)}px;background:${color}"></i>`;
  return drawing(
    `body{background:#f3f2ee;padding:0 70px;display:flex;flex-direction:column;justify-content:center}
.flow{display:grid;grid-template-columns:270px 1fr 270px 1fr 300px;align-items:center;height:300px}
.box{height:130px;border:6px solid #1a2138;border-radius:24px;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;font:600 30px Fredoka}
.box small{font:700 18px Nunito;color:#4f556e;margin-top:4px}
.arrows{display:flex;flex-direction:column;gap:22px;padding:0 10px;font:700 18px/1.25 Nunito;text-align:center}
.arrows div{border-bottom:5px solid #1a2138;padding-bottom:6px;position:relative}
.arrows div.l{border-bottom:0;border-top:5px solid #1a2138;padding:6px 0 0}
h2{font:600 30px Fredoka;margin:56px 0 22px}
.mem{display:grid;grid-template-columns:240px 1fr;row-gap:20px;align-items:center;font:700 22px Nunito}
.mem div{display:flex;align-items:center;gap:16px}.mem i{display:block;height:50px;border:5px solid #1a2138;border-radius:12px}`,
    `<div class="flow"><div class="box" style="background:#fffdf6">Claude Code<small>one of ${sessions} sessions</small></div>
<div class="arrows"><div>initialize, tools/list →</div><div class="l">← answered from the cache</div></div>
<div class="box" style="background:#ffcf3f">mcp-lazy<small>stdio wrapper</small></div>
<div class="arrows"><div>first tool call starts it →</div><div class="l">--idle 10m stops it again</div></div>
<div class="box" style="background:#2fc6b3">MCP server<small>browser-use --cli-mcp</small></div></div>
<h2>${sessions} idle sessions</h2>
<div class="mem"><span>without mcp-lazy</span><div>${bar(full, "#ff4d6d")}${(full / 1000).toFixed(1)} GB</div><span>with mcp-lazy</span><div>${bar(hi * sessions, "#7fe283")}${lo * sessions} to ${hi * sessions} MB</div></div>`,
  );
}

function nodHtml({ dir }) {
  const config = blob(dir, "config.toml").toString("utf8");
  const axes = [...config.matchAll(/^\[\[axis\]\]\n([\s\S]*?)(?=\n\s*\n|\n#|(?![\s\S]))/gm)].map((m) => Object.fromEntries([...m[1].matchAll(/^(\w+) = ("?)([^"\n#]*?)\2\s*(#.*)?$/gm)].map(([, k, , v]) => [k, v])));
  const face = (side) => `<svg width="300" height="300" viewBox="0 0 300 300"><circle cx="150" cy="150" r="138" fill="#ffcf3f" stroke="#1a2138" stroke-width="10"/>
<ellipse cx="105" cy="120" rx="13" ry="19" fill="#1a2138"/><ellipse cx="195" cy="120" rx="13" ry="19" fill="#1a2138"/>
<ellipse cx="${150 + side * 52}" cy="208" rx="24" ry="19" fill="#ff4d6d" stroke="#1a2138" stroke-width="8"/>
<path d="M ${150 + side * 52 - side * 44} 204 q ${side * 14} 6 ${side * 18} 2" fill="none" stroke="#1a2138" stroke-width="7" stroke-linecap="round"/></svg>`;
  const card = (axis, side, arrow) => `<div class="card">${face(side)}<div class="arrow">${arrow}</div><b>${escape(axis.name)}</b><code class="mono">${escape(axis.when)}</code></div>`;
  const down = axes.find((a) => a.name === "scroll down");
  const up = axes.find((a) => a.name === "scroll up");
  return drawing(
    `body{background:#2fc6b3;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:26px}
.cards{display:flex;gap:110px}
.card{position:relative;display:flex;flex-direction:column;align-items:center;gap:12px}
.card b{font:600 38px Fredoka}
.card code{font-size:22px;background:#1a2138;color:#e8edff;border-radius:12px;padding:8px 16px}
.arrow{position:absolute;top:96px;right:-86px;font:600 84px Fredoka}
.card:first-child .arrow{right:auto;left:-86px}
p{font:700 23px Nunito;background:#fffdf6;border:5px solid #1a2138;border-radius:18px;padding:12px 24px}`,
    `<div class="cards">${card(down, -1, "↓")}${card(up, 1, "↑")}</div><p>${Number(down.speed).toLocaleString("en-US")} px/s per unit past ${down.deadzone}, up to ${Number(down.max_speed).toLocaleString("en-US")} px/s, at ${config.match(/^fps = (\d+)/m)[1]} camera frames a second</p>`,
  );
}

function keepaliveHtml({ dir }) {
  const lua = blob(dir, "keepalive.lua").toString("utf8");
  const [on] = lua.match(/setTitle\(on and "([^"]+)"/).slice(1);
  const item = (text, o = {}) => `<div class="item${o.dim ? " dim" : ""}${o.hot ? " hot" : ""}">${o.check ? "✓" : ""}<span>${escape(text)}</span></div>`;
  return drawing(
    `body{background:#1d9a8f}
.bar{height:44px;background:#f3f2ee;border-bottom:5px solid #1a2138;display:flex;align-items:center;justify-content:flex-end;gap:26px;padding:0 26px;font:700 20px Nunito}
.bar .me{background:#ffcf3f;border:4px solid #1a2138;border-radius:10px;padding:0 12px;height:34px;display:flex;align-items:center;font-size:24px}
.batt{width:38px;height:19px;border:3px solid #1a2138;border-radius:5px;padding:2px}.batt i{display:block;width:70%;height:100%;background:#1a2138;border-radius:2px}
.menu{position:absolute;top:58px;right:24px;background:#fffdf6;border:5px solid #1a2138;border-radius:18px;padding:10px;font:700 23px Nunito}
.item{display:flex;align-items:center;height:46px;padding:0 14px 0 44px;position:relative;border-radius:10px}
.item.dim{color:#7d86a8}.item.hot{background:#115e59;color:#fffdf6}
.item:not(:empty)::before{content:""}.item{white-space:nowrap}
.item>:first-child{}
.sep{height:4px;background:#e2ddd0;margin:8px 10px;border-radius:2px}
.tip{position:absolute;left:70px;bottom:70px;font:600 30px Fredoka;color:#fffdf6}
.tip code{display:block;margin-top:12px;font-size:24px;background:#1a2138;border-radius:14px;padding:12px 18px;color:#e8edff}`,
    `<div class="bar"><span class="me">${on}</span><span class="batt"><i></i></span><span>Fri Dec 12</span><span>9:41 AM</span></div>
<div class="menu">${item("Keepalive: on", { dim: true })}${item("System sleep disabled", { dim: true })}<div class="sep"></div>${item("Holding sleep assertions:", { dim: true })}${item("  caffeinate 4123: PreventDiskIdle, PreventUserIdleDisplaySleep, PreventUserIdleSystemSleep", { dim: true })}<div class="sep"></div>${item("Turn on", { check: true, dim: true })}${item("Turn off", { hot: true })}</div>
<div class="tip">Lid closed, still awake<code class="mono">$ keepalive on</code></div>`,
  ).replace(/<div class="item([^"]*)">✓<span>/g, '<div class="item$1"><b style="position:absolute;left:16px">✓</b><span>');
}

function settingsSyncHtml({ dir }) {
  const readme = blob(dir, "README.md").toString("utf8");
  const table = readme.match(/^\| live vs base[\s\S]*?(?=\n\n)/m)[0].split("\n").filter((l) => !/^\|\s*-/.test(l)).map((l) => l.split("|").slice(1, -1).map((c) => c.trim()));
  const [head, ...body] = table;
  const laptop = (label, x, y) => `<div class="mac" style="left:${x}px;top:${y}px"><div class="screen"></div><div class="base"></div><span>${label}</span></div>`;
  return drawing(
    `body{background:#fff5dc;display:flex;align-items:center;padding:0 60px;gap:50px}
.macs{position:relative;width:470px;height:560px;flex:none}
.mac{position:absolute;width:170px;text-align:center;font:700 19px Nunito}
.screen{width:150px;height:96px;margin:0 auto;background:#121838;border:7px solid #1a2138;border-radius:12px 12px 4px 4px}
.base{width:186px;height:16px;margin-left:-8px;background:#1a2138;border-radius:3px 3px 10px 10px}
.mac span{display:block;margin-top:6px}
.doc{position:absolute;left:160px;top:214px;width:150px;height:130px;background:#ffcf3f;border:6px solid #1a2138;border-radius:14px;display:flex;align-items:center;justify-content:center;font:700 22px Nunito}
svg{position:absolute;inset:0}
h1{font:600 34px Fredoka;margin-bottom:22px}
table{border-collapse:separate;border-spacing:0;border:6px solid #1a2138;border-radius:18px;overflow:hidden;font:700 22px Nunito;background:#fffdf6}
th{background:#2fc6b3;text-align:left;padding:14px 18px;font:600 22px Fredoka;border-bottom:5px solid #1a2138}
td{padding:16px 18px;border-top:3px solid #e2ddd0}tr:nth-child(2) td{border-top:0}
td:last-child{color:#115e59}`,
    `<div class="macs"><svg width="470" height="560"><path d="M235 150 V214 M120 420 L180 344 M350 420 L290 344" stroke="#1a2138" stroke-width="6" stroke-linecap="round" stroke-dasharray="2 14"/></svg>${laptop("this Mac", 150, 10)}${laptop("work Mac", 0, 420)}${laptop("old Mac", 300, 420)}<div class="doc">prefs.json</div></div>
<div><h1>For each key, on every run</h1><table><tr>${head.map((h) => `<th>${escape(h)}</th>`).join("")}</tr>${body.map((r) => `<tr>${r.map((c) => `<td>${escape(c)}</td>`).join("")}</tr>`).join("")}</table></div>`,
  );
}

function herdrHtml({ dir }) {
  const mods = git(dir, ["ls-tree", "--name-only", "HEAD", "mods/"]).trim().split("\n").map((m) => m.split("/").pop());
  const glow = blob(dir, "mods/glow-pane/main.js").toString("utf8");
  const colors = Object.fromEntries([...glow.match(/CLAUDE_COLORS = \{([^}]+)\}/)[1].matchAll(/(\w+): "(#[0-9a-f]{6})"/g)].map((m) => [m[1], m[2]]));
  const marks = Object.fromEntries([...blob(dir, "mods/spaces-fit/main.js").toString("utf8").match(/const MARK = \{([^}]+)\}/)[1].matchAll(/(\w+): "(#[0-9a-f]{6})"/g)].map((m) => [m[1], m[2]]));
  const icon = (name) => blob(dir, `mods/glow-pane/${name}.svg`).toString("utf8").replace(/<svg/, '<svg width="15" height="15"');
  const t = { bg: "#21252b", fg: "#abb2bf", dim: "#767676", border: "#323844", blocked: "#e06c75", working: "#e5c07b", chrome: "#1b1e23" };
  const spaces = [["site", "ansi6", true], ["moonlet", "ansi5"], ["herdr", "ansi4"], ["nod", "ansi3"], ["notes", "ansi2"], ["ops", "ansi1"]];
  const badge = (name, color) => `<b class="badge" style="background:${colors[color]}33;border-color:${colors[color]}">${name}</b>`;
  const head = (n, name, folder, branch, status, o = {}) => `<div class="head${o.blocked ? " blocked" : ""}"><span class="num">${n}</span>${o.claude ? '<span class="claude">✳</span>' : ""}${name}<span class="dim">${folder}</span>${branch ? `<span class="dim" style="opacity:.75">${branch}</span>` : ""}<span style="flex:1"></span>${o.host ? `<span class="host">${o.host}</span>` : ""}${status}${o.buttons ? `<span class="btns">${["split-right", "split-down", "minimize", "zoom", "close"].map(icon).join("")}</span>` : ""}</div>`;
  const line = (s, c = t.fg) => `<div style="color:${c}">${s || "&nbsp;"}</div>`;
  return drawing(
    `body{background:${t.bg};color:${t.fg};display:flex;font-size:15px}
.side{width:125px;flex:none;background:${t.chrome};border-right:1px solid ${t.border};display:flex;flex-direction:column}
.lights{height:43px;display:flex;gap:9px;padding:15px 0 0 15px}.lights i{width:14px;height:14px;border-radius:50%}
.spaces{flex:1;display:flex;flex-direction:column;align-items:center;gap:10px;padding-top:10px}
.space{width:104px;padding:8px 0 6px;border-radius:10px;display:flex;flex-direction:column;align-items:center;gap:5px;font:600 13px Nunito;color:${t.dim}}
.space.on{background:#2c313a;color:${t.fg}}
.space i{width:42px;height:42px;border-radius:12px;display:flex;align-items:center;justify-content:center;font:700 21px Nunito;color:#fff;font-style:normal}
.agents{height:29px;display:flex;align-items:center;justify-content:center;gap:10px;font:700 13px Nunito;color:${t.dim};border-top:1px solid ${t.border}}
.agents i{width:8px;height:8px;border-radius:50%;display:inline-block;margin-right:4px}
.foot{height:55px;border-top:1px solid ${t.border}}
.work{flex:1;display:flex;flex-direction:column;min-width:0}
.tabs{height:50px;flex:none;display:flex;align-items:flex-end;gap:4px;padding:0 12px;border-bottom:1px solid ${t.border};background:${t.chrome}}
.tab{height:38px;padding:0 18px;display:flex;align-items:center;gap:8px;font:700 15px Nunito;color:${t.dim};border-radius:9px 9px 0 0}
.tab.on{background:${t.bg};color:${t.fg};border:1px solid ${t.border};border-bottom:0}
.body{flex:1;display:grid;grid-template-columns:1.25fr 1fr;grid-template-rows:1fr 1fr;min-height:0}
.pane{display:flex;flex-direction:column;border:1px solid ${t.border};min-height:0;overflow:hidden}
.pane.focus{border-color:#61afef}
.pane:first-child{grid-row:span 2}
.head{height:24px;flex:none;display:flex;align-items:center;gap:9px;padding:0 12px;font:500 14.4px Nunito;border-bottom:1px solid ${t.border};position:relative;white-space:nowrap}
.head>*{position:relative}
.head.blocked{border-color:${t.blocked}}.head.blocked::before{content:"";position:absolute;inset:0;background:${t.blocked};opacity:.45}
.num{font-size:13px;font-weight:700;color:${t.dim}}.dim{color:${t.dim}}
.claude{color:#d97757;font-size:15px}
.badge{padding:0 7px;height:20px;display:flex;align-items:center;border-radius:6px;border:1px solid;font-weight:700;color:#e6e9ef}
.host{padding:0 6px;height:18px;display:flex;align-items:center;border:1px solid ${t.border};border-radius:5px;font-size:12.5px;color:${t.dim}}
.need{padding:0 7px;height:20px;display:flex;align-items:center;border-radius:6px;background:${t.blocked}40;font-size:12.5px;font-weight:700;color:#ffd5d9}
.btns{display:flex;gap:6px;color:${t.dim}}.btns svg{color:${t.dim}}
.spin{width:13px;height:13px;border:2px solid ${t.working};border-right-color:transparent;border-radius:50%}
.term{flex:1;padding:10px 14px;font:14px/1.45 "DejaVu Sans Mono",monospace;white-space:pre;overflow:hidden}
.status{height:34px;flex:none;border-top:1px solid ${t.border};background:${t.chrome};display:flex;align-items:center;gap:18px;padding:0 16px;font:600 13.5px Nunito;color:${t.dim}}`,
    `<div class="side"><div class="lights"><i style="background:#ff5f57"></i><i style="background:#febc2e"></i><i style="background:#28c840"></i></div>
<div class="spaces">${spaces.map(([n, c, on]) => `<div class="space${on ? " on" : ""}"><i style="background:${marks[c]}">${n[0].toUpperCase()}</i>${n}</div>`).join("")}</div>
<div class="agents"><span><i style="background:${t.working}"></i>1</span><span><i style="background:${t.blocked}"></i>1</span><span><i style="background:#61afef"></i>2</span></div><div class="foot"></div></div>
<div class="work"><div class="tabs"><div class="tab on">projects</div><div class="tab">pictures</div><div class="tab">notes</div></div>
<div class="body">
<div class="pane focus">${head(1, badge("sphere", "blue"), "projects-3", "feature/projects-3", `<span class="spin"></span><span class="dim">4m</span>`, { claude: true, buttons: true })}<div class="term">${[
      line("> make the sphere tiles sharp on retina screens", "#e6e9ef"),
      line(""),
      line("● Read(src/worlds/projects/tiles.ts)"),
      line("  └  Read 214 lines", t.dim),
      line(""),
      line("● Update(src/worlds/projects/tiles.ts)"),
      line("  └  Updated with 9 additions and 3 removals", t.dim),
      line('     <span style="color:#98c379">+  const src = dpr > 1 ? tile2x : tile;</span>'),
      line(""),
      line("● Bash(npm run test:e2e -- projects)"),
      line("  └  15 passed (41.2s)", t.dim),
      line(""),
      line("● The tiles now load the 1024×640 copy when the"),
      line("  screen's pixel ratio is above 1."),
      line(""),
      line(`<span style="color:${t.working}">✻ Checking the other worlds… (4m · esc to interrupt)</span>`),
    ].join("")}</div></div>
<div class="pane">${head(2, badge("pictures", "purple"), "projects-3", "", `<span class="need">Needs you</span>`, { claude: true, blocked: true, host: "Cloud 1" })}<div class="term">${[
      line("● Both renders of orange-addison are ready."),
      line(""),
      line("  Which should be the cover?", "#e6e9ef"),
      line(""),
      line(`  <span style="color:#61afef">❯ 1. The camera's view</span>`),
      line("    2. The whole planet sprite"),
      line("    3. Type something else"),
    ].join("")}</div></div>
<div class="pane">${head(3, "zsh", "herdr-mods", "main", `<span class="dim">idle 12m</span>`)}<div class="term">${[
      line(`<b style="color:#2aa7d6">herdr-mods</b> <span style="color:#3d9bff">(main)</span> ❯ ls mods`),
      ...Array.from({ length: Math.ceil(mods.length / 3) }, (_, r) => line(escape(mods.slice(r * 3, r * 3 + 3).map((m) => m.padEnd(16)).join("")), "#61afef")),
      line(`<b style="color:#2aa7d6">herdr-mods</b> <span style="color:#3d9bff">(main)</span> ❯ ${CURSOR.replace("#e8edff", t.fg)}`),
    ].join("")}</div></div>
</div><div class="status"><span>flat layout</span><span>${mods.length} mods</span></div></div>`,
  );
}

function orangeHtml() {
  const screens = ["Level 1/Background.png", "Level 2/orange2-01.png", "Level 3/orange3-01 1.png"];
  return drawing(
    `body{background:#1a2138;display:flex;align-items:center;justify-content:center;gap:48px}
.phone{width:330px;height:620px;border:9px solid #f3f2ee;border-radius:44px;overflow:hidden;background:#000}
.phone img{width:100%;height:100%;object-fit:cover;object-position:50% 32%;display:block}
figure{display:flex;flex-direction:column;align-items:center;gap:16px;font:600 30px Fredoka;color:#f3f2ee}`,
    screens.map((f, i) => `<figure><div class="phone"><img src="/repo/orange-addison/HEAD/Assets/Sprites/${encodeURI(f)}"></div>${i + 1}</figure>`).join(""),
  );
}

function yuttleHtml() {
  const rows = [
    ["DowntownerApp, the shuttle's own app", 7.6, "#ff4d6d"],
    ["Linear regression", 10.11, "#b9c2e6"],
    ["Linear regression, with the app's ETAs", 7.83, "#b9c2e6"],
    ["Neural network", 4.98, "#2fc6b3"],
    ["Neural network, with the app's ETAs", 4.67, "#2fc6b3"],
  ];
  return drawing(
    `body{background:#fff5dc;padding:0 80px;display:flex;flex-direction:column;justify-content:center}
h1{font:600 42px Fredoka}p.sub{font:700 22px Nunito;color:#4f556e;margin:8px 0 40px}
.row{display:grid;grid-template-columns:430px 1fr;align-items:center;height:92px;font:700 23px Nunito}
.bar{display:flex;align-items:center;gap:16px;font:600 26px Fredoka}.bar i{display:block;height:58px;border:5px solid #1a2138;border-radius:14px}`,
    `<h1>Minutes off, per stop on the Blue line</h1><p class="sub">126,478 bus positions, scraped every 10 seconds for three weeks</p>${rows.map(([label, min, color]) => `<div class="row"><span>${label}</span><div class="bar"><i style="width:${min * 58}px;background:${color}"></i>${min.toFixed(2)}</div></div>`).join("")}`,
  );
}


function fableHtml({ dir }) {
  const gen = blob(dir, "convex/chapterGeneration.ts").toString("utf8");
  const who = [...gen.matchAll(/"(\w+) is a (\d+)-year-old/g)].map((m) => `${m[1]}, ${m[2]}`);
  const text = gen.match(/model: "(gpt[^"]+)"/)[1];
  const image = gen.match(/model: "(dall-e[^"]+)"/)[1].replace("dall-e-", "DALL·E ");
  const size = gen.match(/size: "(\d+x\d+)"/)[1].replace("x", "×");
  const step = (title, body, color) => `<div class="step" style="background:${color}"><b>${title}</b><span>${body}</span></div>`;
  return drawing(
    `body{background:#121838;display:flex;flex-direction:column;justify-content:center;padding:0 60px;color:#f3f2ee}
h1{font:600 46px Fredoka;margin-bottom:40px}
.flow{display:flex;align-items:center;gap:14px}
.step{width:250px;height:300px;border:6px solid #f3f2ee;border-radius:26px;padding:24px;display:flex;flex-direction:column;gap:14px;color:#1a2138}
.step b{font:600 30px/1.1 Fredoka}.step span{font:700 21px/1.35 Nunito}
.flow i{font:600 44px Fredoka;font-style:normal}`,
    `<h1>Create Your Fable</h1><div class="flow">${[
      step("The cast", `${who.join(" and ")}, written into every prompt`, "#fff5dc"),
      step(text, "writes chapter 1 in three parts", "#ffcf3f"),
      step(image, `draws each part, ${size}, cartoonish`, "#2fc6b3"),
      step("Convex", "stores the chapter's texts and images for the story page", "#a26bff"),
    ].join("<i>→</i>")}</div>`,
  );
}

const site = (url, alt, o = {}) => ({ type: "shot", kind: "site", url, alt, ...o });
const archive = (stamp, url, alt, o = {}) => ({ type: "shot", kind: "earlier", url: `https://web.archive.org/web/${stamp}if_/${url}`, alt, ...o });
const old = (repo, at, alt, o = {}) => ({ type: "shot", kind: "earlier", build: { repo, at }, alt, ...o });
const asset = (path, alt, o = {}) => ({ type: "blob", path, alt, ...o });
const readme = (o = {}) => ({ type: "readme", ...o });
const video = (id, still, alt) => ({ type: "video", kind: "video", id, still, alt });
const pdf = (path, page, alt, o = {}) => ({ type: "pdf", path, page, alt, ...o });
const arcade = (id, alt, steps) => ({ type: "shot", kind: "terminal", local: `/arcade-games/${id}/index.html`, wait: 1_000, steps, alt });
const drawn = (kind, alt, html, viewport) => ({ type: "render", kind, alt, html, viewport });
const unity = (scene, alt, o = {}) => ({ type: "render", kind: "game", alt, html: (ctx) => unityHtml(ctx, scene, o), until: () => document.body.dataset.done });

const EMOJI_CSS = "@import url('https://fonts.googleapis.com/css2?family=Noto+Color+Emoji&display=block');";
const typed = (keys) => [{ until: () => document.querySelector("#term")?.dataset.state === "running", wait: 2_500 }, ...keys.map((k) => (k.startsWith("\\") ? { press: k.slice(1), wait: 900 } : { type: k, wait: 400 }))];

const MORSE = Object.fromEntries(".- -... -.-. -.. . ..-. --. .... .. .--- -.- .-.. -- -. --- .--. --.- .-. ... - ..- ...- .-- -..- -.-- --..".split(" ").map((code, i) => [code, String.fromCharCode(65 + i)]));
const POKEMON_SETS = ["bulba", "charm", "squir", "cater", "weedl", "pidge", "ratta", "spear", "ekans", "pikac", "sands"];
const lastLine = (screen) => screen.trim().split("\n").at(-1).trim();

const PICTURES = {
  "ice-puzzle": { why: "no WebGL build; both levels drawn whole from the scene files and prefabs", focus: [0.5, 0.45], from: [unity("Assets/Scenes/Level 1.unity", "The whole of Ice Puzzle's first level, drawn from the game's scene file", { fit: true }), unity("Assets/Scenes/Level 2.unity", "The whole of the second level", { fit: true })] },
  "orange-addison": { why: "no WebGL build; the three screens' own background sprites, in phone frames", focus: [0.5, 0.47], from: [drawn("game", "The three screens of Orange Addison, each the game's own sprite of the small orange planet", orangeHtml), unity("Assets/Scenes/Screen 1.unity", "The first screen as its camera frames it, drawn from the scene file")] },
  Headstrong: { why: "no WebGL build; the hub and The Climb drawn from the scene files", focus: [0.6, 0.45], from: [unity("Assets/Scenes/Hub.unity", "The Headstrong hub with its level doors, drawn from the game's scene file"), unity("Assets/Scenes/The Climb.unity", "The whole of The Climb, a Headstrong level", { fit: true })] },
  "bicycle-scramble": { why: "no WebGL build; the arena drawn from the scene file", focus: [0.5, 0.5], from: [unity("Assets/Scenes/Main.unity", "The Bicycle Scramble arena with the cyclist, drawn from the game's scene file")] },
  "morse-game": { why: "the real Python quiz running in the site's arcade terminal, answered right, then stopped for its score", focus: [0.3, 0.25, 1.6], from: [arcade("morse-game", "The Morse quiz in a terminal after six right answers, showing its accuracy and average speed", [...typed(["char", "\\Enter"]), ...Array.from({ length: 6 }, () => ({ reply: (screen) => MORSE[lastLine(screen)].toLowerCase(), wait: 900 })), { press: "Control+c", wait: 1_500 }])] },
  "yale-butteries": { why: "no live app or screenshots anywhere, and its logo art is food doodles, not the app; a plain tile", from: [] },
  "knock-lock": { why: "no photos of the lock; the secret knock and the LED ring, drawn from the sketch's own constants", focus: [0.5, 0.5], from: [drawn("diagram", "The secret knock, Shave and a hair cut, two bits, as the gaps the Arduino sketch stores, beside its 12 LED ring lit green for open", knockHtml)] },
  "lindagoolsbee.com": { why: "the 2024 campaign page; the live site is the after-the-election one", focus: [0.5, 0.42], from: [archive("20240904212216", "http://lindagoolsbee.com/", "The campaign home page, Elect Linda Goolsbee for State Representative, September 2024")] },
  "led-ringlight": { why: "no photos; each attempt's LEDs drawn in the colours its sketch sets", focus: [0.5, 0.5], from: [drawn("diagram", "The five ring light sketches drawn as rings of LEDs in the colours each one sets, the last with 255 white LEDs", ringlightHtml)] },
  "papyrus-viewer": { why: "live site", focus: [0.45, 0.6], from: [site("https://addisongoolsbee.github.io/papyrus-viewer/", "Papyrus fragments laid out in the viewer")] },
  dotfiles: { why: "a shell with the .zshrc loaded says more than its text", focus: [0.5, 0.5], from: [drawn("diagram", "A zsh session in the dotfiles repo counting its 97 aliases, running poop and the glo git log alias", dotfilesHtml)] },
  "gnome-torture": { why: "it is a one line terminal prank; the LaunchAgent it leaves behind", focus: [0.5, 0.5], from: [drawn("diagram", "The one line install on a friend's Mac, then launchctl showing the gnome LaunchAgent that plays the sound every 77 seconds", gnomeHtml)] },
  website: { why: "live site", focus: [0.4, 0.55], from: [site("https://yalecomputersociety.org/", "The Yale Computer Society home page, We are y/cs")] },
  "yale-shuttle-generative-art": { why: "the README's demo video, at the frame where the shuttle circles are up", focus: [0.5, 0.45], from: [video("d2sUghRlTS0", "maxres3", "Shuttle arrival circles pulsing on the installation's screen")] },
  "addisongoolsbee.com": { why: "the live home page, then the first version", focus: [0.3, 0.4], from: [site("https://addisongoolsbee.com/", "The addisongoolsbee.com home page"), asset("public/images/initialWebsite.png", "The first version of the site", { kind: "earlier" })] },
  YaleClubs: { why: "a plain tile until the photo of Addison and Michael Chu comes; in the card, a club's page has the photo banner; the events page and the browse list follow", cover: false, focus: [0.5, 0.45], from: [site("https://yaleclubs.io/", "A club's page on YaleClubs, Pitches and Tones with its photo banner", { wait: 6_000, steps: [{ click: "text=Pitches and Tones", wait: 4_000 }], clip: { x: 40, y: 0, width: 1200, height: 520 } }), site("https://yaleclubs.io/Events", "The YaleClubs events page with a featured campus event", { wait: 7_000 }), site("https://yaleclubs.io/", "Browsing every club on YaleClubs", { wait: 6_000 })] },
  "pokemon-quiz": { why: "the real Python quiz running in the site's arcade terminal, naming every Pokemon in order", focus: [0, 0, 1.25], from: [arcade("pokemon-quiz", "The Pokemon quiz in a terminal, the first 28 named in order", typed(["\\Enter", "\\Enter", ...POKEMON_SETS]))] },
  "wattage-warlords": { why: "no photo of the box survives; the hand drawn circuit is the best record", focus: [0.5, 0.5], from: [asset("IMG_0264.jpg", "The first hand drawn sketch of the Wattage Warlords circuit", { kind: "diagram", at: "2fffc08" }), asset("materials/circuit_diagram.jpg", "The final circuit diagram, drawn to match the inside of the box", { kind: "diagram" })] },
  "blindfold-art": { why: "the README's play video shows the game itself", focus: [0.5, 0.45], from: [video("FT7aO8jUFfY", "maxres3", "Gamma Gary painting by pressing the box to his nose"), readme({ pick: [3, 2], alts: { 3: "A fairy painted blindfolded, in progress, one partner calling out directions" } }), video("JQTGooub0d4", "maxres3", "A full game in progress")] },
  addisongoolsbee: { why: "it is the GitHub profile README, so the profile page", focus: [0.5, 0.3], from: [site("https://github.com/AddisonGoolsbee", "Addison's GitHub profile with its README", { wait: 4_000, css: ".Header,.header-logged-out,.js-header-wrapper{display:none!important}", steps: [{ eval: () => document.querySelectorAll("article p").forEach((p) => /reach me/i.test(p.textContent) && p.remove()) }] })] },
  "sir-stabbys-torture-device": { why: "the README's pamphlets are what players held", focus: [0.5, 0.25], from: [readme()] },
  "yuttle-tracker": { why: "the writeup has no figures; its results drawn as a chart", focus: [0.5, 0.5], from: [drawn("diagram", "Average minutes off per Blue line stop: the shuttle app 7.60, linear regression 10.11, the neural network 4.98, and 4.67 with the app's ETAs", yuttleHtml), pdf("Yuttle Tracker Writeup.pdf", 1, "The first page of the Yuttle Tracker writeup", { kind: "diagram" })] },
  "motion-mapper": { why: "live site", focus: [0.6, 0.55], from: [site("https://addisongoolsbee.github.io/motion-mapper/", "The robot arm in Motion Mapper", { wait: 8_000 })] },
  bulletin: { why: "live site at the top of the board, with one message open", focus: [0.5, 0.45], from: [site("https://dotbulletin.com/", "Dot Bulletin's dots, one opened: the authors must be so cool, they prob wrote a cool message in the green dot over there", { wait: 12_000, steps: [{ eval: () => scrollTo(0, 0), wait: 1_000 }, { at: [1065, 152], wait: 1_500 }] })] },
  interactive: { why: "the class's projects, not its index page", focus: [0.5, 0.45], from: [site("https://addisongoolsbee.github.io/interactive/quimbus/", "Quimbus Quiz, a goose that helps you decide"), site("https://addisongoolsbee.github.io/interactive/exercises/website-as-food/index.html", "Website as Food: resize the page until the burger is eaten"), site("https://addisongoolsbee.github.io/interactive/exercises/ambience/index.html", "The Ambience exercise"), site("https://addisongoolsbee.github.io/interactive/exercises/arrangement/index.html", "Image Arrangements")] },
  wefable: { why: "a HackMIT app that needed Convex and OpenAI keys, never kept online; its generation pipeline from the code", focus: [0.5, 0.5], from: [drawn("diagram", "WeFable's pipeline: two characters, GPT-4o writing a chapter in three parts, DALL·E 3 drawing each part, Convex storing the chapter", fableHtml)] },
  reoxidizer: { why: "the thesis poster, then the system diagram", focus: [0.5, 0.3], from: [pdf("documents/poster.pdf", 1, "The Reoxidizer thesis poster", { kind: "diagram" }), asset("documents/systemDiagram.png", "The Reoxidizer system diagram", { kind: "diagram" })] },
  rankyale: { why: "the live site only shows its final results; the April 2025 build in use, with placeholder names, then its sandwich mode", focus: [0.5, 0.55], from: [old("rankyale", "HEAD", "RankYale's head to head vote, from the April 2025 build with placeholder names", { setup: "rankyale" }), old("rankyale", "HEAD", "RankYale's head to head vote in sandwich mode, from the April 2025 build with placeholder names", { setup: "rankyale", steps: [{ click: "text=Sandwich", wait: 3_000 }] })] },
  "speed-poser": { why: "needs a webcam; the built app with a blank camera, showing the start pose to copy", focus: [0.5, 0.45], from: [old("speed-poser", "HEAD", "Speed Poser's start screen with the Superstar pose to copy drawn over the camera", { kind: "app", setup: "camera", wait: 25_000 })] },
  "sandwich-mode": { why: "the README's own captures, without its icon", focus: [0.5, 0.5], from: [readme({ pick: [1, 2, 3, 4] })] },
  "gh-auto-mirror": { why: "a shell tool; its output when it made the dump-truck-news mirror", focus: [0.5, 0.5], from: [drawn("diagram", "gh-mirror-create mirroring emoji-news into dump-truck-news, with the script's INFO and SUCCESS lines", mirrorHtml)] },
  alpharabbit: { why: "live site", focus: [0.5, 0.3], from: [site("https://addisongoolsbee.github.io/alpharabbit/", "AlphaRabbit's table of recent 13F filings", { wait: 9_000 })] },
  "dump-truck-news": { why: "live site, with an emoji font so the emojipasta shows", focus: [0.5, 0.35], from: [site("https://www.dumptrucknews.com/", "The Dump Truck News front page", { wait: 8_000, css: `${EMOJI_CSS} body, body * { font-family: Georgia, "Times New Roman", serif, "Noto Color Emoji" }`, steps: [{ click: "text=TECHNOLOGY", wait: 4_000 }, { eval: () => document.fonts.ready }] })] },
  thebutton: { why: "live site; it turns headless browsers away, so full Chrome", focus: [0.5, 0.4], from: [site("https://theglobalcounter.com/", "The Global Counter, live, with its button", { full: true, wait: 9_000 })] },
  "herdr-mods": { why: "Herdr is Ogulcan Celik's app; this draws what Addison's flat layout and glow-pane headers look like", focus: [0.45, 0.4], from: [drawn("diagram", "A drawing of Addison's Herdr setup: the narrow spaces rail, tabs, and glow-pane headers with pane numbers, Claude colour badges, a Needs you flag and an idle timer", herdrHtml)] },
  "mcp-lazy": { why: "a stdio wrapper; what it answers and what it saves", focus: [0.5, 0.45], from: [drawn("diagram", "mcp-lazy between Claude Code and an MCP server, answering the handshake from its cache, and 25 idle sessions at 1.9 GB without it against 25 to 75 MB with it", lazyHtml)] },
  nod: { why: "a camera tool; the two gestures its config binds", focus: [0.5, 0.45], from: [drawn("diagram", "Two faces pursing their lips to each side, scroll down and scroll up, with the thresholds from nod's config", nodHtml)] },
  moonlet: { why: "live game", focus: [0.5, 0.42], from: [site("https://moonlet.spotflop.dev/", "The Moonlet title screen over its planet", { wait: 12_000 })] },
  keepalive: { why: "a menu bar item; the menu its Hammerspoon module builds", focus: [0.6, 0.3], from: [drawn("diagram", "A drawing of the keepalive menu bar item switched on, its menu listing the caffeinate sleep assertions and Turn on and Turn off", keepaliveHtml)] },
  "mac-settings-sync": { why: "a sync script; the three way merge from its README", focus: [0.5, 0.5], from: [drawn("diagram", "Three Macs sharing one prefs.json, beside the README's table of what each run does for a key", settingsSyncHtml)] },
  mouthpiece: { why: "a dictation tool; real misheard phrases run through its parser", focus: [0.4, 0.5], from: [drawn("diagram", "Phrases as Apple's model heard them, like Chord pain too, and the key presses and pane commands bin/phrase turns them into", mouthpieceHtml)] },
};


const PDFJS = "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/";

const pdfHtml = (src, page, width) => `<!doctype html><body style="margin:0;background:#fff"><canvas></canvas><script type="module">
import * as pdfjs from "/pdfjs/pdf.min.mjs";
pdfjs.GlobalWorkerOptions.workerSrc = "/pdfjs/pdf.worker.min.mjs";
const doc = await pdfjs.getDocument(${JSON.stringify(src)}).promise;
const p = await doc.getPage(${page});
const view = p.getViewport({ scale: ${width} / p.getViewport({ scale: 1 }).width });
const canvas = document.querySelector("canvas");
[canvas.width, canvas.height] = [view.width, view.height];
await p.render({ canvasContext: canvas.getContext("2d"), viewport: view }).promise;
document.body.dataset.done = "1";
</script>`;

async function createRenderer(browser) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  let html = "";
  await page.route("https://render.invalid/**", async (route) => {
    const path = decodeURIComponent(new URL(route.request().url()).pathname);
    const [, root, ...rest] = path.split("/");
    if (root === "fonts") return route.fulfill({ body: readFileSync(join(FONTS, posix.basename(path))), contentType: "font/woff2" });
    if (root === "public") return route.fulfill({ body: readFileSync(join(PUBLIC, ...rest)), contentType: MIME[extOf(path)] ?? "application/octet-stream" });
    if (root === "three") return route.fulfill({ body: readFileSync(THREE_JS), contentType: "text/javascript" });
    if (root === "pdfjs") return route.fulfill({ response: await route.fetch({ url: PDFJS + rest.join("/") }), contentType: "text/javascript" });
    if (root === "repo") {
      const [name, ref, ...file] = rest;
      return route.fulfill({ body: execFileSync("git", ["cat-file", "blob", `${ref}:${file.join("/")}`], { cwd: join(CACHE, `${name}.git`), maxBuffer: 1 << 28 }), contentType: MIME[extOf(path)] ?? "application/octet-stream" });
    }
    return route.fulfill({ body: html, contentType: "text/html; charset=utf-8" });
  });
  return async ({ html: body, viewport = { width: 1280, height: 800 }, selector, until }) => {
    html = body;
    await page.setViewportSize(viewport);
    await page.goto("https://render.invalid/");
    await page.evaluate(() => document.fonts.ready);
    if (until) await page.waitForFunction(until, null, { timeout: 60_000 });
    await page.evaluate(() => Promise.all([...document.images].map((i) => i.decode().catch((e) => { throw new Error(`${i.src}: ${e.message}`); }))));
    return selector ? page.locator(selector).screenshot() : page.screenshot();
  };
}

function expand(src, { repo, dir }) {
  if (src.type !== "readme") return [src];
  const refs = readmeRefs(dir, repo);
  return (src.pick ?? refs.map((_, i) => i)).map((i) => ({ type: "ref", ref: refs[i], alt: src.alts?.[i] ?? refs[i].alt }));
}

async function collectMedia(listed, out, refresh) {
  for (const dir of [MEDIA, SHOTS, REMOTE]) mkdirSync(dir, { recursive: true });
  const unplanned = out.map((e) => e.name).filter((n) => !PICTURES[n]);
  if (unplanned.length) throw new Error(`no PICTURES entry for ${unplanned.join(", ")}`);
  const server = await serve(PUBLIC, PORT);
  const browser = await chromium.launch({
    executablePath: process.env.PLAYWRIGHT_CHROME_PATH,
    args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"],
  });
  const encode = await createEncoder(browser);
  const render = await createRenderer(browser);
  const written = new Set();
  const tileBytes = [];
  try {
    for (const entry of out) {
      const repo = listed.get(entry.repo ?? entry.name);
      const dir = join(CACHE, `${repo.name}.git`);
      const slug = entry.name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
      const plan = PICTURES[entry.name];
      const ctx = { repo, dir, entry };
      const load = (src) => {
        if (src.type === "shot") return shoot(browser, src, refresh);
        if (src.type === "ref") return sourceOf(dir, src.ref);
        if (src.type === "blob") return execFileSync("git", ["cat-file", "blob", `${src.at ?? "HEAD"}:${src.path}`], { cwd: join(CACHE, `${src.repo ?? repo.name}.git`), maxBuffer: 1 << 28 });
        if (src.type === "video") return download(`https://i.ytimg.com/vi/${src.id}/${src.still}.jpg`);
        if (src.type === "pdf") return render({ html: pdfHtml(`/repo/${src.repo ?? repo.name}/${src.at ?? "HEAD"}/${src.path}`, src.page, src.width ?? 1600), selector: "canvas", until: () => document.body.dataset.done });
        if (src.type === "render") return render({ html: src.html(ctx), viewport: src.viewport, until: src.until });
        throw new Error(`unknown picture source ${src.type}`);
      };
      entry.homepage = homepageOf(repo);
      if (plan.cover === false) entry.plain = true;
      entry.images = [];
      for (const src of plan.from.flatMap((s) => expand(s, ctx))) {
        const cover = !entry.images.length;
        const share = src.share ?? (src.kind === "site" || src.kind === "earlier" || src.kind === "app" ? SITE_SHARE : 0.96);
        const { thumb, large, tiles } = await (async () => encode(await load(src), { maxShare: share, frame: src.frame ?? 0.4, focus: cover ? plan.focus ?? [0.5, 0.5] : null }))().catch((e) => {
          throw new Error(`${entry.name}, ${src.alt ?? src.type}: ${e.message}`);
        });
        const file = `${slug}-${entry.images.length + 1}`;
        const put = (name, img) => {
          writeFileSync(join(MEDIA, name), Buffer.from(img.b64, "base64"));
          written.add(name);
        };
        put(`${file}.webp`, large);
        put(`${file}-t.webp`, thumb);
        if (tiles) {
          put(`${file}-tile.webp`, tiles[0]);
          put(`${file}-tile2x.webp`, tiles[1]);
          tileBytes.push(statSync(join(MEDIA, `${file}-tile.webp`)).size, statSync(join(MEDIA, `${file}-tile2x.webp`)).size);
        }
        entry.images.push({ file, w: large.w, h: large.h, alt: src.alt, ...(src.kind ? { kind: src.kind } : {}) });
        console.log(`  ${entry.name}: ${file} ${src.kind ?? "readme"} ${large.w}x${large.h}${tiles ? ` tiles q${tiles[0].quality}/${tiles[1].quality}` : ""}`);
      }
      if (!entry.images.length) delete entry.images;
    }
  } finally {
    await browser.close();
    if (fullChrome) await (await fullChrome).close();
    server.close();
  }
  for (const f of readdirSync(MEDIA)) if (!written.has(f)) unlinkSync(join(MEDIA, f));
  const bytes = [...written].reduce((n, f) => n + statSync(join(MEDIA, f)).size, 0);
  console.log(`${out.filter((r) => r.images).length} repos with pictures, ${written.size} files, ${bytes} bytes, tiles ${Math.min(...tileBytes)} to ${Math.max(...tileBytes)} bytes`);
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
  const byName = new Map(repos.map((r) => [r.name, r]));
  const mineOf = (repo) => history(clone(repo)).filter(isMine).sort((a, b) => a.time - b.time);
  for (const repo of repos) {
    if (EXCLUDE[repo.name] || MEMBERS.has(repo.name)) continue;
    const group = GROUPS[repo.name];
    const parts = [repo, ...(group?.also ?? []).map((n) => byName.get(n))];
    const counted = parts.map((r) => ({ repo: r, mine: mineOf(r) })).filter((p) => p.mine.length >= (p.repo.fork ? FORK_MIN : 1));
    if (!counted.length || counted[0].repo !== repo) continue;
    const mine = counted.flatMap((p, part) => p.mine.map((c) => ({ ...c, part }))).sort((a, b) => a.time - b.time);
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
  await collectMedia(new Map(repos.map((r) => [r.name, r])), out, refresh);

  const json = JSON.stringify({ login: LOGIN, generated: new Date().toISOString().slice(0, 10), languages, repos: out });
  mkdirSync(resolve(OUT, ".."), { recursive: true });
  writeFileSync(OUT, json);
  const commits = out.reduce((n, r) => n + r.dt.length, 0);
  console.log(`${out.length} repos, ${commits} commits, ${json.length} bytes, ${gzipSync(json).length} gzipped`);
}

await main();
