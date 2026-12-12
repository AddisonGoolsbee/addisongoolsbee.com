import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { encryptWithPassword } from "../tests/support/encrypt.ts";

const root = resolve(import.meta.dirname, "..");
const payloads = JSON.parse(readFileSync(resolve(root, ".secrets/payloads.json"), "utf8"));
const words = JSON.parse(readFileSync(resolve(root, "tests/passwords.local.json"), "utf8"));

const norm = (w) => w?.normalize("NFKC").toLowerCase().replace(/\s+/g, "");
const sealed = {};
const byWord = {};
for (const [place, p] of Object.entries(payloads)) {
  const word = p.word && (p.raw ? words[p.word]?.trim().toLowerCase() : norm(words[p.word]));
  const cap = word && word.replace(/\b\p{L}/gu, (c) => c.toUpperCase());
  const plain = p.template ? word && JSON.stringify(p.template).replaceAll("{word}", word).replaceAll("{Word}", cap) : p.word ? word : p.text;
  if (!plain) throw new Error(`nothing to seal for ${place}`);
  if (p.after) {
    const key = norm(words[p.after]);
    if (!key) throw new Error(`no word to seal ${place} under`);
    byWord[place] = await encryptWithPassword(plain, `addisongoolsbee-${key}`);
  } else sealed[place] = await encryptWithPassword(plain, `addisongoolsbee-place:${place}`);
}

const body = (o) =>
  Object.entries(o)
    .map(([k, v]) => `  ${JSON.stringify(k)}:\n    "${v}",`)
    .join("\n");
writeFileSync(
  resolve(root, "src/secrets/sealed.ts"),
  `export const SEALED: Record<string, string> = {\n${body(sealed)}\n};\n\nexport const SEALED_BY_WORD: Record<string, string> = {\n${body(byWord)}\n};\n`,
);
console.log(`sealed ${Object.keys(sealed).length} places and ${Object.keys(byWord).length} links`);
