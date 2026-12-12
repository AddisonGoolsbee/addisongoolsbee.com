import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { encryptWithPassword } from "../tests/support/encrypt.ts";

const root = resolve(import.meta.dirname, "..");
const payloads = JSON.parse(readFileSync(resolve(root, ".secrets/payloads.json"), "utf8"));
const words = JSON.parse(readFileSync(resolve(root, "tests/passwords.local.json"), "utf8"));

const sealed = {};
for (const [place, p] of Object.entries(payloads)) {
  const word = p.word && words[p.word]?.normalize("NFKC").toLowerCase().replace(/\s+/g, "");
  const plain = p.template ? word && JSON.stringify(p.template).replaceAll("{word}", word) : p.word ? word : p.text;
  if (!plain) throw new Error(`nothing to seal for ${place}`);
  sealed[place] = await encryptWithPassword(plain, `addisongoolsbee-place:${place}`);
}

const body = Object.entries(sealed)
  .map(([k, v]) => `  ${JSON.stringify(k)}:\n    "${v}",`)
  .join("\n");
writeFileSync(resolve(root, "src/secrets/sealed.ts"), `export const SEALED: Record<string, string> = {\n${body}\n};\n`);
console.log(`sealed ${Object.keys(sealed).length} places`);
