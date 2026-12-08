import { readFileSync } from "node:fs";
import { resolve } from "node:path";

export const secretsSourcePath = resolve(__dirname, "../../src/utils/secrets.ts");

export const secretHashes = [...readFileSync(secretsSourcePath, "utf8").matchAll(/hash:\s*"([0-9a-f]{64})"/g)].map(
  (match) => match[1],
);
