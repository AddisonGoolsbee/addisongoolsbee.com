import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { expect, it } from "vitest";

const SRC = resolve(__dirname, "../../src");

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (name === "previousVersions") return [];
    return statSync(path).isDirectory() ? sources(path) : /\.(ts|tsx)$/.test(name) ? [path] : [];
  });
}

it("every cookie the site sets lives on path /, the one path a total reset expires", () => {
  const writes = sources(SRC).flatMap((file) => [...readFileSync(file, "utf8").matchAll(/document\.cookie\s*=\s*(`[^`]*`|"[^"]*"|'[^']*')/g)].map((m) => [file, m[1]]));
  expect(writes.length).toBeGreaterThan(0);
  for (const [file, value] of writes) expect(value, file).toMatch(/path=\/[;`"' ]/);
});
