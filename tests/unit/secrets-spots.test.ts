// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { APPLE, ready, WAITING } from "../../src/secrets/waiting";
import { his } from "../../src/secrets/his";
import { over } from "../../src/secrets/spots/Soup";
import { ODDS, pick } from "../../src/secrets/spots/reload";
import { trollKey, trollLabel } from "../../src/secrets/troll/host";
import { secretHashes } from "../support/secretHashes";

describe("spots waiting on Addison's images", () => {
  it("stay off until the image is in src/assets/his", () => {
    expect(his("belly")).toBeUndefined();
    expect(ready()).toEqual(WAITING.filter((w) => w.needs.every((n) => his(n))));
    for (const w of WAITING) expect(secretHashes, w.id).not.toContain(w.hash);
  });

  it("chain the apple words, each one letter longer", () => {
    const apples = WAITING.filter((w) => w.id.startsWith("apple-"));
    expect(apples.map((w) => w.hash)).toEqual(APPLE);
    expect(apples.every((w) => w.chain)).toBe(true);
    expect(apples.map((w) => w.needs[0])).toEqual(["apple-1", "apple-2", "apple-3", "apple-4"]);
  });

  it("spill the soup only when it lands on the portrait", () => {
    const r = { left: 100, top: 100, right: 300, bottom: 400 };
    expect(over({ x: 200, y: 200 }, r)).toBe(true);
    expect(over({ x: 50, y: 200 }, r)).toBe(false);
  });

  it("swap the portrait on a rare reload, never on the first visit", () => {
    const files = ["reload-1", "reload-2", "reload-3"];
    expect(pick(false, 0, files)).toBeNull();
    expect(pick(true, ODDS + 0.01, files)).toBeNull();
    expect(pick(true, 0, files)).toBe("reload-1");
    expect(pick(true, ODDS * 0.99, files)).toBe("reload-3");
    expect(pick(true, 0, [])).toBeNull();
  });
});

describe("the troll's host", () => {
  it("is only a subdomain of the site, and only his name opens it", async () => {
    expect(trollLabel("addisongoolsbee.com")).toBeNull();
    expect(trollLabel("127.0.0.1")).toBeNull();
    expect(trollLabel("www.addisongoolsbee.com")).toBe("www");
    expect(await trollKey("www.addisongoolsbee.com")).toBeNull();
  });

  it("never names him in the source", () => {
    const src = readFileSync(resolve(__dirname, "../../src/secrets/troll/host.ts"), "utf8");
    expect(src).not.toMatch(/foolsbee/i);
  });
});
