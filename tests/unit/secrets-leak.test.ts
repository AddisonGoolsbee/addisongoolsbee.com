import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { expect, it } from "vitest";
import { secretHashes } from "../support/secretHashes";

const ROOT = resolve(__dirname, "../..");
const SKIP = new Set(["node_modules", ".git", "dist", "test-results", "playwright-report", "baselines"]);
const KNOWN = new Set(["defd36", "d201cb", "678d17", "037525", "08d256", "171613", "223ef7", "32d1ab", "a00649", "d417d0", "8705a4", "d5c716", "6b41a4", "d40728", "7efc06", "106f81", "e63cf3", "5f6026", "19da12", "15b033"]);

const hash = (s: string) => createHash("sha256").update("addisongoolsbee-" + s.normalize("NFKC").toLowerCase().replace(/\s+/g, "")).digest("hex");

function files() {
  const out = [join(ROOT, "index.html")];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      if (SKIP.has(name)) continue;
      const path = join(dir, name);
      if (statSync(path).isDirectory()) walk(path);
      else if (/\.(ts|tsx|js|mjs|json|html|txt|xml|md|css|svg)$/.test(name) && name !== "passwords.local.json") out.push(path);
    }
  };
  for (const dir of ["src", "public", "tests", "scripts"]) {
    try {
      walk(join(ROOT, dir));
    } catch {}
  }
  return out;
}

function everyHash() {
  const out: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) walk(path);
      else if (/\.(ts|tsx)$/.test(name)) out.push(...[...readFileSync(path, "utf8").matchAll(/"([0-9a-f]{64})"/g)].map((m) => m[1]));
    }
  };
  walk(join(ROOT, "src"));
  return out;
}

it("no word sits in plain text anywhere in the repo, apart from the ones that always did", () => {
  const wanted = new Set([...secretHashes, ...everyHash()]);
  const hits: string[] = [];
  for (const file of files()) {
    readFileSync(file, "utf8")
      .split("\n")
      .forEach((line, i) => {
        if (line.length > 2000) return;
        const tries = new Set<string>();
        for (const m of line.matchAll(/["'`]([^"'`]{1,80})["'`]/g)) tries.add(m[1]);
        const tokens = line.split(/[^\p{L}\p{N}'_-]+/u).filter(Boolean);
        for (let a = 0; a < tokens.length; a++) for (let b = a + 1; b <= Math.min(tokens.length, a + 5); b++) tries.add(tokens.slice(a, b).join(" "));
        for (const t of tries) {
          const h = hash(t);
          if (wanted.has(h) && !KNOWN.has(h.slice(0, 6))) hits.push(`${h.slice(0, 6)} ${relative(ROOT, file)}:${i + 1}`);
        }
      });
  }
  expect(hits).toEqual([]);
}, 30_000);
