import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { decryptWithPassword, encryptWithPassword } from "../tests/support/encrypt.ts";

const root = resolve(import.meta.dirname, "..");
const payloads = JSON.parse(readFileSync(resolve(root, ".secrets/payloads.json"), "utf8"));
const words = JSON.parse(readFileSync(resolve(root, "tests/passwords.local.json"), "utf8"));

const out = resolve(root, "src/secrets/sealed.ts");
const before = readFileSync(out, "utf8");
const section = (name) => Object.fromEntries([...(before.split(`export const ${name}`)[1]?.split("};")[0] ?? "").matchAll(/"([^"]+)":\s*"([0-9a-f]+)"/g)].map((m) => [m[1], m[2]]));
const old = { SEALED: section("SEALED:"), SEALED_BY_WORD: section("SEALED_BY_WORD:") };
let kept = 0;
const seal = async (plain, password, prev) => {
  if (prev && (await decryptWithPassword(prev, password)) === plain) {
    kept++;
    return prev;
  }
  return encryptWithPassword(plain, password);
};

const norm = (w) => w?.normalize("NFKC").toLowerCase().replace(/\s+/g, "");
const sealed = {};
const byWord = {};
for (const [place, p] of Object.entries(payloads)) {
  if (p.template?.blurb && !p.template.blurb.startsWith("Howdy!")) throw new Error(`${place} blurb must start with Howdy!`);
  const word = p.word && (p.raw ? words[p.word]?.trim().toLowerCase() : norm(words[p.word]));
  const cap = word && word.replace(/\b\p{L}/gu, (c) => c.toUpperCase());
  const plain = p.template ? word && JSON.stringify(p.template).replaceAll("{word}", word).replaceAll("{Word}", cap) : p.word ? word : p.text;
  if (!plain) throw new Error(`nothing to seal for ${place}`);
  if (p.after) {
    const key = norm(words[p.after]);
    if (!key) throw new Error(`no word to seal ${place} under`);
    byWord[place] = await seal(plain, `addisongoolsbee-${key}`, old.SEALED_BY_WORD[place]);
  } else sealed[place] = await seal(plain, `addisongoolsbee-place:${place}`, old.SEALED[place]);
}

const body = (o) =>
  Object.entries(o)
    .map(([k, v]) => `  ${JSON.stringify(k)}:\n    "${v}",`)
    .join("\n");
writeFileSync(
  out,
  `export const SEALED: Record<string, string> = {\n${body(sealed)}\n};\n\nexport const SEALED_BY_WORD: Record<string, string> = {\n${body(byWord)}\n};\n`,
);
console.log(`sealed ${Object.keys(sealed).length} places and ${Object.keys(byWord).length} links, ${kept} unchanged`);
