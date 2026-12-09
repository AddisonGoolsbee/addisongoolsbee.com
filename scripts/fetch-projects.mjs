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
const MEDIA = resolve(import.meta.dirname, "../public/project-media");
const SHOTS = join(CACHE, "shots");
const REMOTE = join(CACHE, "remote");
const UA = "site-projects-fetch";
const THUMB = 480;
const LARGE = 1600;
const MIN_SIDE = 160;
const SKIP_IMAGE = /shields\.io|badgen\.net|badge|github-readme-stats|komarev|codecov|travis-ci|circleci|\.svg(\?|$)/i;
const PARKED = /domain (is |may be )?for sale|buy this domain|parked (free|domain)|this domain is parked|hugedomains|sedoparking|dan\.com/i;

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
    headers: { "User-Agent": UA, Accept: "application/vnd.github+json" },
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

const siteOf = (repo) =>
  /^https?:\/\//.test(repo.homepage ?? "") ? repo.homepage : repo.has_pages ? `https://${LOGIN.toLowerCase()}.github.io/${repo.name}/` : null;

async function visit(browser, repo, url, refresh) {
  const shot = join(SHOTS, `${repo.name}.png`);
  const note = join(SHOTS, `${repo.name}.json`);
  if (!refresh && existsSync(note)) {
    const { live, reason, final } = JSON.parse(readFileSync(note, "utf8"));
    return { live, reason, final, shot: existsSync(shot) ? readFileSync(shot) : null };
  }
  if (existsSync(shot)) unlinkSync(shot);
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const result = { live: false, reason: "", final: "", shot: null };
  try {
    const res = await page.goto(url, { waitUntil: "load", timeout: 45_000 });
    if (!res?.ok()) throw new Error(`HTTP ${res?.status()}`);
    await page.waitForLoadState("networkidle", { timeout: 10_000 }).catch(() => {});
    await page.waitForTimeout(3_000);
    const text = await page.evaluate(() => document.body?.innerText ?? "");
    if (PARKED.test(text) || PARKED.test(new URL(page.url()).host)) throw new Error(`parked at ${page.url()}`);
    result.live = true;
    result.final = page.url();
    result.shot = await page.screenshot();
    writeFileSync(shot, result.shot);
  } catch (e) {
    result.reason = e.message.split("\n")[0];
  } finally {
    await page.close();
  }
  writeFileSync(note, JSON.stringify({ live: result.live, reason: result.reason, final: result.final }));
  return result;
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
  return async (buf) => {
    const type = sniff(buf);
    if (!type) throw new Error("unknown image format");
    current = buf;
    const out = await page.evaluate(
      async ({ type, thumb, large, min }) => {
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
        if (share > 0.96) return { skip: `blank, ${Math.round(share * 100)}% one color` };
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
      { type, thumb: THUMB, large: LARGE, min: MIN_SIDE },
    );
    if (out.skip) throw new Error(out.skip);
    return out;
  };
}

async function collectMedia(listed, out, refresh) {
  for (const dir of [MEDIA, SHOTS, REMOTE]) mkdirSync(dir, { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROME_PATH });
  const encode = await createEncoder(browser);
  const written = new Set();
  try {
    for (const entry of out) {
      const repo = listed.get(entry.name);
      const dir = join(CACHE, `${repo.name}.git`);
      const slug = repo.name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
      const sources = readmeRefs(dir, repo).map((ref) => ({ label: ref.url, alt: ref.alt, site: false, load: () => sourceOf(dir, ref) }));
      const site = siteOf(repo);
      entry.homepage = "";
      if (site) {
        const { live, reason, final, shot } = await visit(browser, repo, site, refresh);
        if (live) entry.homepage = final;
        if (shot) sources.push({ label: site, alt: `The ${repo.name} homepage`, site: true, load: () => shot });
        else console.log(`  ${repo.name}: no screenshot of ${site}: ${reason}`);
      }
      entry.images = [];
      for (const src of sources) {
        try {
          const { thumb, large, share } = await encode(await src.load());
          const file = `${slug}-${entry.images.length + 1}`;
          writeFileSync(join(MEDIA, `${file}.webp`), Buffer.from(large.b64, "base64"));
          writeFileSync(join(MEDIA, `${file}-t.webp`), Buffer.from(thumb.b64, "base64"));
          written.add(`${file}.webp`).add(`${file}-t.webp`);
          entry.images.push({ file, w: large.w, h: large.h, alt: src.alt, ...(src.site ? { site: true } : {}) });
          console.log(`  ${repo.name}: ${file} ${large.w}x${large.h} (${Math.round(share * 100)}% top color) from ${src.label}`);
        } catch (e) {
          console.log(`  ${repo.name}: skipped ${src.label}: ${e.message.split("\n")[0]}`);
        }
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
    const dir = clone(repo, refresh);
    const mine = history(dir).filter(isMine).sort((a, b) => a.time - b.time);
    if (!mine.length) continue;
    const base = mine[0].time;
    let prev = base;
    const description = (repo.description ?? "").trim();
    out.push({
      name: repo.name,
      description: about(description, readmeSummary(dir)),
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
  await collectMedia(new Map(repos.map((r) => [r.name, r])), out, refresh);

  const json = JSON.stringify({ login: LOGIN, generated: new Date().toISOString().slice(0, 10), languages, repos: out });
  mkdirSync(resolve(OUT, ".."), { recursive: true });
  writeFileSync(OUT, json);
  const commits = out.reduce((n, r) => n + r.dt.length, 0);
  console.log(`${out.length} repos, ${commits} commits, ${json.length} bytes, ${gzipSync(json).length} gzipped`);
}

await main();
