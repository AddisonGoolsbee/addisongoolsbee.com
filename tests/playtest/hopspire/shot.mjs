#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { chromium } from "@playwright/test";

const [svgPath, out, clip] = process.argv.slice(2);
const browser = await chromium.connect("ws://127.0.0.1:4499/", {
  exposeNetwork: "<loopback>",
  headers: { "x-playwright-launch-options": JSON.stringify({ args: ["--no-sandbox"] }) },
});
const svg = readFileSync(svgPath, "utf8");
const [, w, h] = svg.match(/width="(\d+)" height="(\d+)"/).map(Number);
const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
await page.setContent(`<html><body style="margin:0">${svg}</body></html>`);
const [x, y, cw, ch] = (clip ?? `0,0,${w},${h}`).split(",").map(Number);
await page.screenshot({ path: out, clip: { x, y, width: cw, height: ch } });
await browser.close();
console.log(out);
