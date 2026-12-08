import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, it } from "vitest";
import { secretHashes } from "../support/secretHashes";

it("tests/passwords.example.json lists every secret hash from secrets.ts with an empty password", () => {
  const example = JSON.parse(readFileSync(resolve(__dirname, "../passwords.example.json"), "utf8"));
  expect(Object.keys(example)).toEqual(secretHashes);
  expect(Object.values(example).every((value) => value === "")).toBe(true);
});
