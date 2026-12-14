#!/usr/bin/env node
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "@playwright/test";

const [out] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const root = resolve(import.meta.dirname, "../..");
const data = JSON.parse(readFileSync(join(root, "src/worlds/projects/data/projects.json"), "utf8"));
const media = (f) => `file://${join(root, "public/project-media", f)}`;
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");

const cell = (r) => {
  const pics = r.images ?? [];
  const cover = pics[0];
  const tile = cover && !r.plain ? `<img class="tile" src="${media(`${cover.file}-tile2x.webp`)}">` : `<div class="tile none">plain name tile</div>`;
  const rest = pics.map((p) => `<figure><img src="${media(`${p.file}-t.webp`)}"><figcaption>${esc(p.kind ?? "readme")}: ${esc(p.alt.slice(0, 70))}</figcaption></figure>`).join("");
  return `<section><h2>${esc(r.name)}</h2><p class="home">${esc(r.homepage || "no site")}</p>${tile}<div class="rest">${rest}</div></section>`;
};

const html = (repos) => `<!doctype html><style>
body{margin:0;padding:16px;background:#121838;font:13px sans-serif;color:#e8edff;display:grid;grid-template-columns:repeat(4,1fr);gap:14px}
section{background:#1a2138;padding:10px;border-radius:10px}
h2{margin:0 0 2px;font-size:17px;color:#ffcf3f}.home{margin:0 0 6px;color:#a8f0dd;font-size:11px;word-break:break-all}
.tile{width:100%;aspect-ratio:512/320;object-fit:cover;display:block;border-radius:6px}
.none{display:grid;place-items:center;background:#303f6f}
.rest{display:flex;gap:6px;margin-top:6px;flex-wrap:wrap}figure{margin:0;width:31%}figure img{width:100%;aspect-ratio:16/10;object-fit:cover;border-radius:4px}
figcaption{font-size:9px;line-height:1.2;color:#e8edffaa}
</style>${repos.map(cell).join("")}`;

const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROME_PATH, args: ["--no-sandbox", "--allow-file-access-from-files"] });
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  const per = 12;
  for (let i = 0; i < data.repos.length; i += per) {
    const sheet = join(out, "sheet.html");
    writeFileSync(sheet, html(data.repos.slice(i, i + per)));
    await page.goto(`file://${sheet}`);
    await page.evaluate(() => Promise.all([...document.images].map((im) => im.decode().catch(() => null))));
    const path = join(out, `covers-${String(i / per + 1).padStart(2, "0")}.png`);
    await page.screenshot({ path, fullPage: true });
    console.log(path);
  }
} finally {
  await browser.close();
}
